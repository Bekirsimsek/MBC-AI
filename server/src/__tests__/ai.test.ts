import { describe, it, expect, vi } from 'vitest';
import { PhotoAnalysisSchema } from '@urban2053/shared';
import { createPhotoAnalyzer, validatedAnalyzer, mockOutput, geminiAnalyzer, groqAnalyzer } from '../services/ai/index.js';
import { validateImage, MAX_PHOTO_BYTES } from '../services/ai/upload.js';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');
const image = { bytes: png, mime: 'image/png' as const };
describe('C6 photo AI', () => {
  it('T15 retries malformed JSON exactly once and returns a safe failure', async () => {
    const generate = vi.fn(async () => '{');
    const result = await validatedAnalyzer('mock', 'mock', generate).analyze(image, []);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ status: 'failed', error: { code: 'AI_ANALYSIS_FAILED' } });
  });
  it('T16 rejects intervention outside the schema and retries', async () => {
    const generate = vi.fn().mockResolvedValueOnce({ ...mockOutput,
      recommended_interventions: [{ intervention_id: 'fountain', rationale: 'test', conditions: [] }] }).mockResolvedValueOnce(mockOutput);
    expect((await validatedAnalyzer('mock', 'mock', generate).analyze(image, [])).status).toBe('ok');
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it('rejects a schema-valid intervention not in the actual catalog', async () => {
    const generate = vi.fn(async () => ({ ...mockOutput,
      recommended_interventions: [{ intervention_id: 'planting', rationale: 'test', conditions: [] }] }));
    expect((await validatedAnalyzer('mock', 'mock', generate).analyze(image, [])).status).toBe('failed');
    expect(generate).toHaveBeenCalledTimes(2);
  });
  it('sends evidence-first instructions for visible damage, physical limits and both sides without changing the schema', async () => {
    const generate = vi.fn(async (_image: unknown, _prompt: string) => mockOutput);
    const result = await validatedAnalyzer('gemini', 'test', generate).analyze(image, []);
    expect(result.status).toBe('ok');
    const prompt = generate.mock.calls[0]![1];
    for (const term of ['sol ve sağ', 'çatlak', 'çukur', 'bozuk bordür', 'istinat duvarı', 'havai hat', 'unknown seç', 'güvenilir referans', 'null yaz']) {
      expect(prompt).toContain(term);
    }
  });
  it('returns a labelled mock and never claims actual observations', async () => {
    const result = PhotoAnalysisSchema.parse(await createPhotoAnalyzer({ AI_PROVIDER: 'mock' }).analyze(image, []));
    expect(result).toMatchObject({ status: 'ok', model: 'mock', area_type: { value: 'unknown' } });
  });
  it('returns a configuration failure with no key', async () => {
    expect(await createPhotoAnalyzer({ AI_PROVIDER: 'gemini' }).analyze(image, [])).toMatchObject({ status: 'failed', error: { code: 'AI_NOT_CONFIGURED', message_tr: expect.stringContaining('GEMINI_API_KEY') } });
  });
  it('validates size, declared MIME and image signature', () => {
    expect(validateImage(png, 'image/png')).toEqual(image);
    expect(() => validateImage(Buffer.from('fake'), 'image/png')).toThrow();
    expect(() => validateImage(png, 'image/jpeg')).toThrow();
    expect(() => validateImage(Buffer.alloc(MAX_PHOTO_BYTES + 1), 'image/png')).toThrow();
  });
  it('uses Gemini structured output with inline image and header-only credentials', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(mockOutput) }] } }] }));
    expect((await geminiAnalyzer('secret', 'gemini-3.8-flash', fetcher).analyze(image, [])).status).toBe('ok');
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).not.toContain('secret');
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'secret' });
    expect(JSON.parse(String(init?.body))).toMatchObject({ generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { additionalProperties: false } },
      contents: [{ parts: [{ inlineData: { mimeType: 'image/png', data: png.toString('base64') } }, { text: expect.any(String) }] }] });
  });
  it('uses Groq strict schema and data URL', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ choices: [{ message: { content: JSON.stringify(mockOutput) } }] }));
    expect((await groqAnalyzer('secret', 'qwen/qwen3.8-27b', fetcher).analyze(image, [])).status).toBe('ok');
    const [, init] = fetcher.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toMatchObject({ response_format: { type: 'json_schema', json_schema: { strict: true } } });
  });
});
