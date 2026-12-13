import { describe, expect, it, vi } from 'vitest';
import { AnalysisSchema, adviceFacts, photoFacts, type AdviceFacts } from '@urban2053/shared';
import fixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { mockOutput, validatedAnalyzer } from '../services/ai/index.js';
import { validatedAdviceWriter } from '../services/ai/advice.js';

const image = { bytes: Buffer.alloc(0), mime: 'image/png' as const };
const analyze = (fields: object) => validatedAnalyzer('mock', 'mock', async () => ({ ...mockOutput, ...fields }))
  .analyze(image, ['planting', 'tree_planting', 'seating']);
const obstacle = (type: string, description: string) => ({ type, description, blocks_pedestrians: 'yes' });

describe('photo classification with simulated provider replies', () => {
  it('asks the model to distinguish tree cover and use natural Turkish in both tasks', async () => {
    const generate = vi.fn(async (_image: unknown, _prompt: string) => mockOutput);
    await validatedAnalyzer('mock', 'mock', generate).analyze(image, []);
    const prompt = generate.mock.calls[0]![1];
    for (const term of ['tree', 'vegetation', 'Türkçe karakterlerle', 'onarım', 'yaya yolu']) expect(prompt).toContain(term);
    const facts = adviceFacts({ ...AnalysisSchema.parse(fixture), measurements: [] })!;
    const write = vi.fn(async (_prompt: string, _facts: string) => ({
      comment: 'Genişlik bilinmiyor.', recommendations: [{ text: 'Önce yerinde ölçün.', basis: 'general' }],
    }));
    expect((await validatedAdviceWriter('mock', 'mock', write).write(facts)).source).toBe('mock');
    const [instruction, input] = write.mock.calls[0]!;
    expect(instruction).toContain('Türkçe karakterlerle');
    expect(input).toContain('Mevcut binadan binaya genişlik: bilinmiyor');
    expect(input).toContain('Yenilemede hedeflenen asgari kaldırım genişliği: ' + facts.sidewalk.required.total_m);
  });

  it('keeps explicit trees separate from shrubs without multiplying the same observation', async () => {
    const tree = { class: 'vegetation', description: 'Sağda ağaçlar görülüyor.', certainty: 'high' };
    const shrubs = { ...tree, description: 'Solda çalılar var.' };
    const photo = await analyze({ observations: [tree, shrubs] });
    expect(photo).toMatchObject({ status: 'ok', observations: [{ ...tree, class: 'tree' }, shrubs] });
    expect(photoFacts(photo)).toBeNull(); // Labelled mock data stays out of the engine.
    if (photo.status !== 'ok') throw Error('Invalid reply');
    // Exercise the shared consumer with a synthetic non-demo model identifier.
    expect(photoFacts({ ...photo, model: 'test-provider' })).toMatchObject({
      existing_trees: [tree.description], vegetation: [shrubs.description],
    });
    const explicit = { ...tree, class: 'tree' };
    expect(await analyze({ observations: [tree, explicit, shrubs] })).toMatchObject({ observations: [explicit, shrubs] });
  });

  it('does not turn uncertainty, negation, vegetation or proposed planting into trees', async () => {
    const observations = ['Ağaç görünmüyor.', 'Ağaç olabilir.', 'Yoğun bitki örtüsü.', 'Ağaç dikilebilir.', 'Ağaç var mı?']
      .map(description => ({ class: 'vegetation', description, certainty: 'medium' }));
    observations.push({ class: 'vegetation', description: 'Ağaç var.', certainty: 'low' });
    expect(await analyze({ observations })).toMatchObject({ observations });
  });

  it('moves absence and damage to evidence, retaining physical barriers even on damaged surfaces', async () => {
    const missing = obstacle('Kaldırım yokluğu', 'Yolun sağında kaldırım yok.');
    const broken = obstacle('Bozuk zemin', 'Sol kaldırım yüzeyi bozuk.');
    const pole = obstacle('Direk', 'Bozuk kaldırım üzerindeki elektrik direği geçişi engelliyor.');
    const photo = await analyze({ obstacles: [missing, pole, broken] });
    expect(photo).toMatchObject({ status: 'ok', obstacles: [pole],
      observations: [missing, broken].map(x => ({ class: 'sidewalk', description: x.description })),
      sustainability_issues: [
        { issue: expect.stringContaining('altyapı'), evidence: missing.description },
        { issue: expect.stringContaining('onarım'), evidence: broken.description },
      ],
    });
    if (photo.status !== 'ok') throw Error('Invalid reply');
    expect(photoFacts({ ...photo, model: 'test-provider' })?.blocking_obstacles).toEqual([pole.description]);
  });

  it('uses the reported surface and preserves uncertainty instead of inventing missing infrastructure', async () => {
    const observations = [{ class: 'sidewalk', description: 'Kaldırımda kırık taş var.', certainty: 'high' },
      { class: 'sidewalk', description: 'Kaldırım olup olmadığı görünmüyor.', certainty: 'low' }];
    const road = obstacle('Yol hasarı', 'Yol yüzeyi bozuk.');
    const photo = await analyze({ observations, obstacles: [road] });
    expect(photo).toMatchObject({ obstacles: [], observations: [...observations, { class: 'road', description: road.description }],
      sustainability_issues: [{ issue: expect.stringContaining('onarım'), evidence: observations[0]!.description },
        { issue: expect.stringContaining('onarım'), evidence: road.description }] });
  });

  it('avoids duplicate evidence and never infers a width from an absent pedestrian path', async () => {
    const description = 'Yaya yolu bulunmuyor.';
    const observations = [{ class: 'sidewalk', description, certainty: 'medium' }];
    const sustainability_issues = [{ issue: 'Yaya altyapısı eksik.', evidence: description }];
    expect(await analyze({ obstacles: [obstacle('Yaya yolu eksikliği', description)], observations, sustainability_issues }))
      .toMatchObject({ obstacles: [], observations, sustainability_issues, width_estimates: { sidewalk_m: null } });
  });

  it('excludes exposed planting sites while preserving unrelated uses and locations', async () => {
    const zone = (location_hint: string, ...suggested_uses: string[]) => ({ description: 'Toprak şerit', location_hint, suggested_uses });
    const other = zone('Avluda', 'planting');
    const photo = await analyze({ candidate_zones: [
      zone('Yamaçta', 'tree_planting'), zone('İstinat duvarının arkasında', 'planting'),
      zone('Elektrik hattı altında', 'tree_planting'), other, zone('Yamaçta', 'planting', 'seating'),
    ] });
    expect(photo).toMatchObject({ candidate_zones: [other, zone('Yamaçta', 'seating')],
      unknowns: expect.arrayContaining([expect.stringContaining('dikim')]) });
  });

  it('never reintroduces rejected evidence and fails invalid schema after a single retry', async () => {
    const photo = await analyze({ obstacles: [obstacle('Kaldırım yokluğu', '3 metre kaldırım yok.')] });
    expect(photo).toMatchObject({ observations: [], obstacles: [], sustainability_issues: [] });
    const invalid = vi.fn(async () => ({ ...mockOutput, observations: [{ class: 'tree' }] }));
    expect(await validatedAnalyzer('mock', 'mock', invalid).analyze(image, []))
      .toMatchObject({ status: 'failed', error: { code: 'AI_ANALYSIS_FAILED' } });
    expect(invalid).toHaveBeenCalledTimes(2);
  });
});

describe('advice evidence and design targets', () => {
  const base = AnalysisSchema.parse(fixture);
  const unknown = adviceFacts({ ...base, measurements: [], photo: null })!;
  const target = { comment: 'Mevcut kaldırım genişliği bilinmiyor.',
    recommendations: [{ text: 'Yenilemede engelsiz geçiş için yeterli genişlik hedefleyin.', basis: 'regulation' }] };

  it('rejects a present compliance claim without a width but accepts a future target on retry', async () => {
    const generate = vi.fn().mockResolvedValueOnce({ ...target, comment: 'Mevcut kaldırım genişliği yeterlidir.' })
      .mockResolvedValueOnce(target);
    const advice = await validatedAdviceWriter('mock', 'mock', generate).write(unknown);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(advice).toMatchObject({ source: 'mock', comment_tr: target.comment, recommendations_basis: ['regulation'] });
  });

  it('does not treat a user or photo estimate as map data', async () => {
    const output = { ...target, recommendations: [{ text: 'Haritaya göre yol genişliğini kontrol edin.', basis: 'map' }] };
    for (const road of ['kullanıcının yazdığı değer', 'fotoğraftan yapay zekâ tahmini, düşük güven', 'haritada elle çizim']) {
      const facts: AdviceFacts = { ...unknown, sidewalk: { ...unknown.sidewalk, road_width_m: 12 }, width_sources: { sidewalk: null, road } };
      const advice = await validatedAdviceWriter('mock', 'mock', async () => output).write(facts);
      expect(advice.source).toBe(road === 'haritada elle çizim' ? 'mock' : 'rules');
    }
  });

  it('rejects moving damaged pavement and accepts a repair tied to the photo', async () => {
    const facts = { ...unknown, photo: { ...unknown.photo, used: true, seen: ['Kaldırım yüzeyi bozuk.'] } };
    const repair = 'Fotoğrafa göre hasarlı yüzeyin onarılması gerekiyor.';
    const generate = vi.fn().mockResolvedValueOnce({ ...target, recommendations: [{ text: 'Bozuk kaldırımı taşıyın.', basis: 'photo' }] })
      .mockResolvedValueOnce({ ...target, recommendations: [{ text: repair, basis: 'photo' }] });
    const advice = await validatedAdviceWriter('mock', 'mock', generate).write(facts);
    expect(advice).toMatchObject({ source: 'mock', recommendations_tr: [repair], recommendations_basis: ['photo'] });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('rejects an explicit photo attribution labelled as regulation and falls back after two replies', async () => {
    const generate = vi.fn(async () => ({ ...target, recommendations: [{ text: 'Fotoğrafa göre kırık zemini onarın.', basis: 'regulation' }] }));
    const advice = await validatedAdviceWriter('mock', 'mock', generate).write(unknown);
    expect(advice.source).toBe('rules');
    expect(generate).toHaveBeenCalledTimes(2);
  });
});

describe('Gemini field reports replayed through the mock provider', () => {
  const mixed = { class: 'vegetation', certainty: 'high',
    description: 'Sol tarafta eğimli yamaç üzerinde kuru otlar, çalılar ve ağaçlar bulunmaktadır.' };
  const missing = obstacle('Yaya Yolu Eksikliği', 'Yol kenarında yürüme alanı bulunmadığından yaya geçişi kısıtlanmaktadır.');
  // The report did not specify a type. Supply the required string without a classification hint.
  const damage = obstacle('', 'Sol taraftaki kaldırımda eksik taşlar ve bozulmalar yürüme yolunu kısıtlamaktadır.');

  it('preserves both the trees and the remaining vegetation at the reported location', async () => {
    const photo = await analyze({ observations: [mixed] });
    if (photo.status !== 'ok') throw Error('Invalid reply');
    expect(photoFacts({ ...photo, model: 'test-provider' })).toMatchObject({
      existing_trees: ['Sol tarafta eğimli yamaç üzerinde ağaçlar bulunmaktadır.'],
      vegetation: ['Sol tarafta eğimli yamaç üzerinde kuru otlar ve çalılar bulunmaktadır.'],
    });
    expect(photo.observations.map(o => o.certainty)).toEqual(['high', 'high']);
    expect(photo.candidate_zones).toEqual([]);
  });

  it.each([[missing, 'altyapı'], [damage, 'onarım']] as const)('records the evidence for %s as %s', async (item, issue) => {
    expect(await analyze({ obstacles: [item] })).toMatchObject({
      obstacles: [], observations: [{ class: 'sidewalk', description: item.description }],
      sustainability_issues: [{ issue: expect.stringContaining(issue), evidence: item.description }],
    });
  });

  it('keeps an already reported tree only once when splitting mixed cover', async () => {
    const tree = { ...mixed, class: 'tree', description: 'Sol tarafta eğimli yamaç üzerinde ağaçlar bulunmaktadır.' };
    expect(await analyze({ observations: [mixed, tree] })).toMatchObject({
      observations: [{ class: 'vegetation', description: expect.stringContaining('kuru otlar ve çalılar') }, tree],
    });
  });

  it('does not split negative, uncertain, low-confidence or future tree lists', async () => {
    const observations = ['bulunmamaktadır', 'bulunabilir', 'dikilecektir', 'bulunup bulunmadığı bilinmiyor']
      .map(end => ({ ...mixed, description: mixed.description.replace('bulunmaktadır', end) }));
    observations.push({ ...mixed, certainty: 'low' }, { ...mixed, description: mixed.description.replace('.', '?') });
    expect(await analyze({ observations })).toMatchObject({ observations });
  });

  it('keeps compound barriers even when the type alone indicates missing infrastructure', async () => {
    const obstacles = [
      { ...missing, description: 'Yol kenarında yürüme alanı bulunmadığından direk yaya geçişini kısıtlamaktadır.' },
      obstacle('Direk', 'Sol taraftaki kaldırımda eksik taşlar ve elektrik direği yürüme yolunu kısıtlamaktadır.'),
      obstacle('Tabela', damage.description + ' Tabela da geçişi engelliyor.'),
    ];
    expect(await analyze({ obstacles: [missing, ...obstacles, damage] })).toMatchObject({ obstacles });
  });
});
