import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import lot from '../../fixtures/lot.analysis.json' with { type: 'json' };
import catalog from '../../../server/data/catalog/plants.json' with { type: 'json' };
import { AnalysisSchema, designDecisions, streetBearingDeg, type Analysis, type PlantRecord } from '../index.js';

const base = () => AnalysisSchema.parse(JSON.parse(JSON.stringify(fixture))) as Analysis;
const records = (Array.isArray(catalog) ? catalog : (catalog as { plants: PlantRecord[] }).plants) as PlantRecord[];
const plants = records.map((p) => ({ ...p, fit: 'suitable' as const, reasons: [], count: null }));
const withSidewalk = (a: Analysis, w: number | null): Analysis => ({ ...a, plant_candidates: plants,
  measurements: a.measurements.map((m) => (m.key === 'sidewalk_width_min' || m.key === 'sidewalk_width_max' ? { ...m, value: w } : m)) });
const get = (a: Analysis, id: string) => designDecisions(a)!.find((d) => d.id === id)!;
const livePhoto = (a: Analysis): Analysis => {
  const p = a.photo!;
  if (p.status !== 'ok') throw new Error('fixture photo');
  return { ...a, photo: { ...p, model: 'gemini-2.5-flash',
    observations: [...p.observations, { class: 'tree', description: 'Kaldırımda genç bir çınar.', certainty: 'high' }],
    obstacles: [...p.obstacles, { type: 'araç', description: 'Kaldırıma park etmiş araç', blocks_pedestrians: 'yes' }] } };
};

describe('tasarım kararları', () => {
  it('answers all seven questions for a street and nothing for a vacant lot', () => {
    expect(designDecisions(base())!.map((d) => d.id)).toEqual(['side', 'green_area', 'trees', 'existing_trees', 'bike', 'priority', 'ai_effect']);
    expect(designDecisions(AnalysisSchema.parse(lot) as Analysis)).toBeNull();
  });

  it('puts trees on the sunny side from the street direction', () => {
    const a = withSidewalk(base(), 3.5);
    expect(streetBearingDeg(a)).toBeCloseTo(90, 0);
    expect(get(a, 'side').answer).toBe('Ağaçları önce kuzey taraftaki kaldırıma dikin.');
    const ns = { ...a, geometry: { ...a.geometry!, site: { type: 'LineString' as const, coordinates: [[28.98, 41.0], [28.98, 41.0002]] as [number, number][] } } };
    expect(get(ns, 'side').answer).toContain('doğu taraftaki');
  });

  it('gives the green area and tree count from the measured sidewalk, with sources', () => {
    const a = withSidewalk(base(), 3.5); // residential: 0,25 + 1,5 → 1,75 m strip
    expect(get(a, 'green_area')).toMatchObject({ status: 'answered', answer: 'Yaklaşık 35 m² (bir kaldırım boyunca).' });
    const trees = get(a, 'trees');
    expect(trees.answer).toMatch(/^2 ağaç: orta boy sokak ağacı/);
    expect(trees.sources).toContain('bitki kataloğu (dikim aralığı, kaynaklı)');
  });

  it('says no trees fit a narrow strip, and nothing fits when the sidewalk cannot be planted', () => {
    expect(get(withSidewalk(base(), 2.6), 'trees').answer).toBe('Bugünkü kaldırıma ağaç dikilemez.');
    const none = withSidewalk(base(), 1.6);
    expect(get(none, 'green_area').answer).toContain('yeşil alan yok');
    expect(get(none, 'side').answer).toContain('bitkilendirilemez');
    expect(get(none, 'priority').answer).toContain('Kaldırımı genişletmek');
  });

  it('without the sidewalk width, answers for a renewed sidewalk and says what to enter', () => {
    const a = withSidewalk(base(), null);
    const area = get(a, 'green_area');
    expect(area.status).toBe('partial');
    expect(area.answer).toContain('yaklaşık 20 m² yeşil şerit');
    expect(area.unlock).toContain('kaldırım genişliğini yazın');
    expect(get(a, 'trees').answer).toMatch(/^Kaldırım yönetmeliğe göre yenilenirse \d+ ağaç: küçük taçlı/);
  });

  it('tells what the photo changed, and asks for a photo when there is none', () => {
    const a = livePhoto(withSidewalk(base(), 3.5));
    expect(get(a, 'existing_trees').answer).toContain('kaldırımda genç bir çınar');
    expect(get(a, 'priority').answer).toContain('kaldırıma park etmiş araç');
    const ai = get(a, 'ai_effect');
    expect(ai.status).toBe('answered');
    expect(ai.detail.join(' ')).toContain('öncelik listesine eklendi');
    const noPhoto = get({ ...a, photo: null }, 'ai_effect');
    expect(noPhoto).toMatchObject({ status: 'missing' });
    expect(noPhoto.unlock).toContain('fotoğrafını yükleyin');
    expect(get(base(), 'ai_effect').answer).toContain('deneme modunda');
    const narrow = get(livePhoto(withSidewalk(base(), 1.6)), 'ai_effect').detail.join(' ');
    expect(narrow).not.toContain('taraf önerisine');
    expect(narrow).not.toContain('önceliklere yansıtıldı');
  });
});
