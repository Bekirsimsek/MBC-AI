import {
  AiCityPlanSchema, CITY_PLAN_PROMPT, aiCityPlanJsonSchema, checkCityPlan, cityFactLines, ruleCityPlan, toCityPlan,
  type AiCityPlan, type CityPlan, type CityProfile,
} from '@urban2053/shared';
import { postJson } from './index.js';

type Provider = 'gemini' | 'groq' | 'mock';
type Generate = (prompt: string, facts: string, signal: AbortSignal) => Promise<unknown>;
export interface CityPlanWriter {
  name: Provider | 'off';
  write(profile: CityProfile): Promise<CityPlan>;
}
const { $schema: _dialect, ...responseSchema } = aiCityPlanJsonSchema();

const OFF_REASON = 'Yapay zekâ anahtarı tanımlı olmadığı için bu plan sabit kurallarla, aynı verilerden hazırlandı.';
const FAILED_REASON = 'Yapay zekâ yanıt veremedi veya yanıtı kurallara uymadı; bu plan sabit kurallarla, aynı verilerden hazırlandı.';

function rules(profile: CityProfile, reason: string): CityPlan {
  return toCityPlan(ruleCityPlan(profile), { source: 'rules', model: null, fallback_reason_tr: reason });
}
export function rulesCityPlanWriter(): CityPlanWriter {
  return { name: 'off', async write(profile) { return rules(profile, OFF_REASON); } };
}

/**
 * The model's answer is shown only if it fits the schema, holds no digit, picks actions from the closed list that answer
 * a measured challenge and cites only known indicators. Otherwise it retries once with the reasons, then falls back to rules.
 */
export function validatedCityPlanWriter(name: Provider, model: string, generate: Generate, timeoutMs = 40_000): CityPlanWriter {
  return { name, async write(profile) {
    const signal = AbortSignal.timeout(timeoutMs);
    const facts = cityFactLines(profile).join('\n');
    let reasons: string[] = [];
    for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
      try {
        const prompt = CITY_PLAN_PROMPT + (attempt ? '\nÖnceki yanıt kurallara uymuyordu; hiç rakam yazmadan şemaya tam uy.' + (reasons.length ? ' Düzeltilmesi gerekenler: ' + reasons.join(' ') : '') : '');
        const output = await generate(prompt, facts, signal);
        if (signal.aborted) break;
        const parsed = AiCityPlanSchema.safeParse(typeof output === 'string' ? JSON.parse(output) : output);
        if (!parsed.success) { reasons = ['Yanıt JSON şemasına uymuyordu veya listede olmayan bir eylem kullanıldı.']; continue; }
        reasons = checkCityPlan(parsed.data, profile);
        if (reasons.length) continue;
        return toCityPlan(parsed.data, { source: name === 'mock' ? 'mock' : 'ai', model, fallback_reason_tr: null });
      } catch { /* Never log provider payloads or credentials. */ }
    }
    return rules(profile, FAILED_REASON);
  } };
}

export function geminiCityPlanWriter(key: string, model: string, fetcher: typeof fetch = fetch): CityPlanWriter {
  if (!key) return rulesCityPlanWriter();
  return validatedCityPlanWriter('gemini', model, async (prompt, facts, signal) => {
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

export function groqCityPlanWriter(key: string, model: string, fetcher: typeof fetch = fetch): CityPlanWriter {
  if (!key) return rulesCityPlanWriter();
  return validatedCityPlanWriter('groq', model, async (prompt, facts, signal) => {
    const data = await postJson(fetcher, 'https://api.groq.com/openai/v1/chat/completions',
      { authorization: 'Bearer ' + key }, {
        model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: 'Bilgiler:\n' + facts }],
        response_format: { type: 'json_schema', json_schema: { name: 'city_plan', strict: true, schema: responseSchema } },
      }, signal) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? '';
  });
}

/** Labelled test answer: picks rule actions but says plainly that no model wrote it. */
export function mockCityPlan(profile: CityProfile): AiCityPlan {
  const r = ruleCityPlan(profile);
  return { situation: 'Deneme metni: bu yorum yapay zekâ tarafından yazılmadı. Gerçek yorum için sunucuda yapay zekâ anahtarı tanımlayın.', actions: r.actions.map((a) => ({ ...a, rationale: 'Deneme metni: bu eylem kurallarla seçildi.' })) };
}

export function createCityPlanWriter(env: NodeJS.ProcessEnv = process.env): CityPlanWriter {
  switch (env.AI_PROVIDER) {
    case 'mock': {
      let current: CityProfile | null = null;
      const writer = validatedCityPlanWriter('mock', 'mock', async () => mockCityPlan(current!));
      return { name: 'mock', write(profile) { current = profile; return writer.write(profile); } };
    }
    case 'gemini': return geminiCityPlanWriter(env.GEMINI_API_KEY?.trim() ?? '', env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash');
    case 'groq': return groqCityPlanWriter(env.GROQ_API_KEY?.trim() ?? '', env.GROQ_MODEL?.trim() || 'qwen/qwen3.8-27b');
    default: return rulesCityPlanWriter();
  }
}
