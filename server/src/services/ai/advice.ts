import {
  ADVICE_PROMPT, AiAdviceSchema, aiAdviceJsonSchema, adviceFactLines, checkAdvice, ruleAdvice,
  type Advice, type AdviceFacts,
} from '@urban2053/shared';
import { postJson } from './index.js';

type Provider = 'gemini' | 'groq' | 'mock';
type Generate = (prompt: string, facts: string, signal: AbortSignal) => Promise<unknown>;
export interface AdviceWriter {
  name: Provider | 'off';
  write(facts: AdviceFacts): Promise<Advice>;
}
const { $schema: _dialect, ...responseSchema } = aiAdviceJsonSchema();

const OFF_REASON = 'Yapay zekâ anahtarı tanımlı olmadığı için bu yorum sabit kurallarla, aynı bilgilerden hazırlandı.';
const FAILED_REASON = 'Yapay zekâ yanıt veremedi veya yanıtı kurallara uymadı; bu yorum sabit kurallarla, aynı bilgilerden hazırlandı.';

function rules(facts: AdviceFacts, reason: string): Advice {
  const r = ruleAdvice(facts);
  return { source: 'rules', model: null, comment_tr: r.comment, recommendations_tr: r.recommendations.map((x) => x.text),
    recommendations_basis: r.recommendations.map((x) => x.basis), fallback_reason_tr: reason };
}

export function rulesAdviceWriter(): AdviceWriter {
  return { name: 'off', async write(facts) { return rules(facts, OFF_REASON); } };
}

/**
 * Model text is accepted only if it fits the schema, holds no digit (every number stays with the engines), names only the
 * plants recommended for this place and backs each recommendation with a fact that exists.
 */
export function validatedAdviceWriter(name: Provider, model: string, generate: Generate, timeoutMs = 30_000): AdviceWriter {
  return { name, async write(facts) {
    const signal = AbortSignal.timeout(timeoutMs);
    const text = [
      ...adviceFactLines(facts),
      `Kaldırımın mevcut genişliği: ${facts.sidewalk.sidewalk_min_m === null ? 'bilinmiyor; ölçüye dayalı uygunluk kararı verilemez' : 'değer var; kaynağı ve belirsizliği yukarıda'}.`,
      `Bölge standardının kaynak doğrulaması: ${facts.street_use_verified ? 'doğrulanmış bölge kategorisi' : 'resmi ek ile karşılaştırılmamış bölge kategorisi'}.`,
      ...(facts.photo.unknowns.length ? [`Fotoğraftan anlaşılamayanlar: ${facts.photo.unknowns.join('; ')}.`] : []),
    ].join('\n');
    let reasons: string[] = [];
    for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
      try {
        const prompt = ADVICE_PROMPT + '\nMevcut genişlik bilinmiyorsa kaldırımın uygun veya uygunsuz olduğunu kesin söyleme; yenileme hedefini mevcut durumdan ayır. Fotoğraftaki dar görünümü ölçüm sayma. Görünür hasar, duvar, yamaç, elektrik hattı ve mevcut bitki örtüsü varsa bunların korunması veya yerinde incelenmesini öncele; doğrulanmamış bölgelerde kesin dikim, genişletme veya altyapı müdahalesi önerme. Bölge standardı doğrulanmamışsa kesin mevzuat uygunluğu iddia etme. Verilen bilinmeyenleri koru.' + (attempt ? '\nÖnceki yanıt kurallara uymuyordu; hiç rakam yazmadan şemaya tam uy.' + (reasons.length ? ' Düzeltilmesi gerekenler: ' + reasons.join(' ') : '') : '');
        const output = await generate(prompt, text, signal);
        if (signal.aborted) break;
        const parsed = AiAdviceSchema.safeParse(typeof output === 'string' ? JSON.parse(output) : output);
        if (!parsed.success) { reasons = ['Yanıt JSON şemasına uymuyordu.']; continue; }
        reasons = checkAdvice(parsed.data, facts);
        if (reasons.length) continue;
        const { comment, recommendations } = parsed.data;
        return { source: name === 'mock' ? 'mock' : 'ai', model, comment_tr: comment, recommendations_tr: recommendations.map((r) => r.text),
          recommendations_basis: recommendations.map((r) => r.basis), fallback_reason_tr: null };
      } catch { /* Never log provider payloads or credentials. */ }
    }
    return rules(facts, FAILED_REASON);
  } };
}

export function geminiAdviceWriter(key: string, model: string, fetcher: typeof fetch = fetch): AdviceWriter {
  if (!key) return rulesAdviceWriter();
  return validatedAdviceWriter('gemini', model, async (prompt, facts, signal) => {
    const data = await postJson(fetcher,
      'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
      { 'x-goog-api-key': key }, {
        systemInstruction: { parts: [{ text: prompt }] },
        contents: [{ role: 'user', parts: [{ text: 'Bilgiler:\n' + facts }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: responseSchema },
      }, signal) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text ?? '').join('') ?? '';
  });
}

export function groqAdviceWriter(key: string, model: string, fetcher: typeof fetch = fetch): AdviceWriter {
  if (!key) return rulesAdviceWriter();
  return validatedAdviceWriter('groq', model, async (prompt, facts, signal) => {
    const data = await postJson(fetcher, 'https://api.groq.com/openai/v1/chat/completions',
      { authorization: 'Bearer ' + key }, {
        model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: 'Bilgiler:\n' + facts }],
        response_format: { type: 'json_schema', json_schema: { name: 'street_advice', strict: true, schema: responseSchema } },
      }, signal) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? '';
  });
}

export const mockAdvice = {
  comment: 'Deneme metni: bu yorum yapay zekâ tarafından yazılmadı. Gerçek yorum için sunucuda yapay zekâ anahtarı tanımlayın.',
  recommendations: [{ text: 'Deneme metni: kaldırımdaki engelsiz yürüme alanını koruyun.', basis: 'regulation' as const }],
};

export function createAdviceWriter(env: NodeJS.ProcessEnv = process.env): AdviceWriter {
  switch (env.AI_PROVIDER) {
    case 'mock': return validatedAdviceWriter('mock', 'mock', async () => mockAdvice);
    case 'gemini': return geminiAdviceWriter(env.GEMINI_API_KEY?.trim() ?? '', env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash');
    case 'groq': return groqAdviceWriter(env.GROQ_API_KEY?.trim() ?? '', env.GROQ_MODEL?.trim() || 'qwen/qwen3.8-27b');
    default: return rulesAdviceWriter();
  }
}
