import {
  AiSatelliteReadingSchema, SATELLITE_ATTRIBUTION_TR, ndviConflict, ndviFactLines, soilFactLines, SATELLITE_PROMPT, aiSatelliteReadingJsonSchema, readingHasNoDigits,
  satelliteDetail, satelliteFactLines, satelliteFrame, satelliteImageUrl,
  type AiSatelliteReading, type SatelliteRequest, type SatelliteResult, type SatelliteFrame, type EarthFactsRequest, type EarthFactsResult,
} from '@urban2053/shared';
import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';
import { postJson } from './ai/index.js';
import { offNdviSource, offSoilSource, polygonCenter, type NdviSource, type SoilSource } from './earthData.js';

type Provider = 'gemini' | 'groq' | 'mock';
export type SatelliteImage = { bytes: Buffer; mime: 'image/jpeg' | 'image/png' };
export type FetchImage = (url: string) => Promise<SatelliteImage | null>;
export interface SatelliteReader {
  name: Provider | 'off';
  model: string | null;
  /** verify returns a Turkish reason when the reading contradicts a measurement; the reader retries once with it. */
  read(image: SatelliteImage, facts: string[], verify?: (reading: AiSatelliteReading) => string | null): Promise<{ reading: AiSatelliteReading | null; source: 'ai' | 'mock' | 'off' | 'failed'; checks_tr?: string[] }>;
}
type Generate = (image: SatelliteImage, prompt: string, facts: string, signal: AbortSignal) => Promise<unknown>;
const { $schema: _dialect, ...responseSchema } = aiSatelliteReadingJsonSchema();
const MAX_IMAGE_BYTES = 2_000_000;
const SATELLITE_GROUNDING = 'Görüntüde çizilmiş bir sınır yoktur; bilgi metninde verilen piksel köşeleri kullanıcı alanını tarif eder. Alan dışındaki çevreyi yalnız bağlam olarak kullan, parsel içi ile karıştırma. Sınırı güvenilir ayırt edemiyorsan cannot_tell ve unclear kullan. Kullanıcının seçtiği kullanım gelecekteki hedefidir, mevcut arazi örtüsü veya geçmişte yapılmış bir işlem değildir. Hedefin gerçekleşip gerçekleşmediğini değil, görünür örtüyle olası çelişkileri değerlendir; uygunluk, toprak türü, eğim, mülkiyet veya dikim kapasitesi hakkında kesin hüküm verme. Rakam yasağı yalnız çıktıya ilişkindir; verilen piksel koordinatlarını çıktıda tekrarlama.';

function satelliteBoundaryFacts(frame: SatelliteFrame, detail: 'low' | 'medium'): string[] {
  const [x0, y0, x1, y1] = frame.bbox;
  const rings = frame.outline.map(ring => ring.map(([x, y]) => [
    Math.round((x - x0) / (x1 - x0) * frame.width_px),
    Math.round((y1 - y) / (y1 - y0) * frame.height_px),
  ]));
  return [
    `Görüntü boyutu: ${frame.width_px} x ${frame.height_px} piksel; başlangıç sol üst, x sağa, y aşağı, kuzey üstte.`,
    `İncelenecek sınırın piksel köşeleri (ilk halka dış sınır, sonraki halkalar iç boşluk): ${JSON.stringify(rings)}.`,
    `Görüntü ayrıntısı: ${detail === 'low' ? 'düşük' : 'orta'}; kesin sınır içi tespit yapamıyorsan belirsizliği belirt.`,
  ];
}

/** One image per lot from EOX; nothing is pre-fetched or tiled in bulk. */
export function eoxImageFetcher(fetcher: typeof fetch = fetch, timeoutMs = 15_000): FetchImage {
  return async (url) => {
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(timeoutMs) });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !/^image\/(jpeg|png)/.test(type)) { await response.body?.cancel(); return null; }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;
      return { bytes, mime: type.startsWith('image/png') ? 'image/png' : 'image/jpeg' };
    } catch { return null; }
  };
}

export function offSatelliteReader(): SatelliteReader {
  return { name: 'off', model: null, async read() { return { reading: null, source: 'off' }; } };
}

/** The reading is kept only if it fits the schema and holds no digit. */
export function validatedSatelliteReader(name: Provider, model: string, generate: Generate, timeoutMs = 45_000): SatelliteReader {
  return { name, model, async read(image, facts, verify) {
    const signal = AbortSignal.timeout(timeoutMs);
    let reason: string | null = null;
    for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
      try {
        const prompt = SATELLITE_PROMPT + '\n' + SATELLITE_GROUNDING + (attempt ? '\nÖnceki yanıt kurallara uymuyordu; hiç rakam yazmadan şemaya tam uy.' + (reason ? ' Düzeltilmesi gereken: ' + reason : '') : '');
        const output = await generate(image, prompt, facts.join('\n'), signal);
        if (signal.aborted) break;
        const parsed = AiSatelliteReadingSchema.safeParse(typeof output === 'string' ? JSON.parse(output) : output);
        if (!parsed.success || !readingHasNoDigits(parsed.data)) { reason = null; continue; }
        const source = name === 'mock' ? 'mock' as const : 'ai' as const;
        const conflict = verify?.(parsed.data) ?? null;
        if (!conflict) return { reading: parsed.data, source };
        if (attempt === 0) { reason = conflict; continue; }
        // Still contradicts the measurement: keep the reading but say so and lower its certainty.
        return { reading: { ...parsed.data, certainty: 'low', unknowns_tr: [...parsed.data.unknowns_tr, conflict].slice(-5) }, source,
          checks_tr: [conflict + ' Uydu ölçümü esas alınmalı; bu yorumun güveni düşük.'] };
      } catch { /* Never log provider payloads, credentials or images. */ }
    }
    return { reading: null, source: 'failed' };
  } };
}

export function geminiSatelliteReader(key: string, model: string, fetcher: typeof fetch = fetch): SatelliteReader {
  if (!key) return offSatelliteReader();
  return validatedSatelliteReader('gemini', model, async (image, prompt, facts, signal) => {
    const data = await postJson(fetcher,
      'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
      { 'x-goog-api-key': key }, {
        systemInstruction: { parts: [{ text: prompt }] },
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: image.mime, data: image.bytes.toString('base64') } },
          { text: 'Kullanıcı bilgileri:\n' + facts }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: responseSchema },
      }, signal) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text ?? '').join('') ?? '';
  });
}

export function groqSatelliteReader(key: string, model: string, fetcher: typeof fetch = fetch): SatelliteReader {
  if (!key) return offSatelliteReader();
  return validatedSatelliteReader('groq', model, async (image, prompt, facts, signal) => {
    const data = await postJson(fetcher, 'https://api.groq.com/openai/v1/chat/completions',
      { authorization: 'Bearer ' + key }, {
        model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: [
          { type: 'text', text: 'Kullanıcı bilgileri:\n' + facts },
          { type: 'image_url', image_url: { url: 'data:' + image.mime + ';base64,' + image.bytes.toString('base64') } },
        ] }], response_format: { type: 'json_schema', json_schema: { name: 'satellite_reading', strict: true, schema: responseSchema } },
      }, signal) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? '';
  });
}

export const mockSatelliteReading: AiSatelliteReading = {
  land_cover: [{ kind: 'unclear', where_tr: 'Deneme verisi: görüntü yapay zekâyla incelenmedi.' }],
  agreement: [{ topic_tr: 'Deneme verisi', status: 'cannot_tell', note_tr: 'Gerçek karşılaştırma için sunucuda yapay zekâ anahtarı tanımlayın.' }],
  summary_tr: 'Deneme verisi: bu yorum yapay zekâ tarafından yazılmadı.', certainty: 'low', unknowns_tr: [],
};

export function createSatelliteReader(env: NodeJS.ProcessEnv = process.env): SatelliteReader {
  switch (env.AI_PROVIDER) {
    case 'mock': return validatedSatelliteReader('mock', 'mock', async () => mockSatelliteReading);
    case 'gemini': return geminiSatelliteReader(env.GEMINI_API_KEY?.trim() ?? '', env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash');
    case 'groq': return groqSatelliteReader(env.GROQ_API_KEY?.trim() ?? '', env.GROQ_MODEL?.trim() || 'qwen/qwen3.8-27b');
    default: return offSatelliteReader();
  }
}

export interface SatelliteService {
  check(req: SatelliteRequest): Promise<SatelliteResult | null>;
  /** NDVI and soil only (one request each, both cached by their sources); null when the lot is too large. */
  earth?(req: EarthFactsRequest): Promise<EarthFactsResult | null>;
}

/** Image and reading for a drawn lot; null when the lot is too large. Results are cached per lot and inputs. */
export interface EarthSources { ndvi: NdviSource; soil: SoilSource }
const OFF_EARTH: EarthSources = { ndvi: offNdviSource, soil: offSoilSource };

export function createSatelliteService(fetchImage: FetchImage, reader: SatelliteReader, directory = cacheDirectory, earth: EarthSources = OFF_EARTH): SatelliteService {
  return { async earth(req) {
    if (!satelliteFrame(req.polygon)) return null;
    const [ndvi, soil] = await Promise.all([
      earth.ndvi(req.polygon).catch(() => null),
      earth.soil(polygonCenter(req.polygon)).catch(() => null),
    ]);
    return { ndvi, soil };
  },
  async check(req) {
    const frame = satelliteFrame(req.polygon);
    if (!frame) return null;
    const { detail, note_tr } = satelliteDetail(req.polygon);
    const key = cacheKey(JSON.stringify(['satellite-v3', reader.name, reader.model, earth === OFF_EARTH, req]));
    const cached = await readCache(directory, key);
    if (cached) return cached as SatelliteResult;
    const base = { outline_3857: frame.outline, attribution_tr: SATELLITE_ATTRIBUTION_TR, detail, detail_note_tr: note_tr, model: reader.model };
    // The image, the measured NDVI and the soil model are independent: fetch them together; each may fail alone.
    const [image, ndvi, soil] = await Promise.all([
      fetchImage(satelliteImageUrl(frame)),
      earth.ndvi(req.polygon).catch(() => null),
      earth.soil(polygonCenter(req.polygon)).catch(() => null),
    ]);
    const measured = { ndvi, soil };
    if (!image) {
      return { ...base, ...measured, status: 'failed', image: null, reading: null, reading_source: 'off',
        message_tr: 'Uydu görüntüsü şu an alınamadı. Harita, fotoğraf ve iklimle sonuç geçerli kalır.' };
    }
    const facts = [...satelliteFactLines(req), ...satelliteBoundaryFacts(frame, detail), ...ndviFactLines(ndvi), ...soilFactLines(soil)];
    const { reading, source, checks_tr } = await reader.read(image, facts, (r) => ndviConflict(r.land_cover.map((c) => c.kind), ndvi));
    const result: SatelliteResult = { ...base, ...measured, status: 'ok', reading, reading_source: source, checks_tr: checks_tr ?? [],
      image: { data_url: `data:${image.mime};base64,${image.bytes.toString('base64')}`, bbox_3857: frame.bbox, width_px: frame.width_px, height_px: frame.height_px },
      message_tr: source === 'off' ? 'Yapay zekâ anahtarı tanımlı olmadığı için görüntü yorumlanmadı; yalnız uydu görünümü gösteriliyor.'
        : source === 'failed' ? 'Yapay zekâ görüntüyü yorumlayamadı veya yanıtı kurallara uymadı; yalnız uydu görünümü gösteriliyor.' : null };
    // A missing measurement is retried next time instead of being cached with the reading.
    const measuredMissing = earth !== OFF_EARTH && (ndvi?.status !== 'ok' || soil?.status === 'unavailable' || !soil);
    if (source !== 'failed' && !measuredMissing) await writeCache(directory, key, result);
    return result;
  } };
}
