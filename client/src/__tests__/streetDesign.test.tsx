import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import { AnalysisSchema, buildScenarios, filterPlants, photoFacts, streetPlan, validateCatalog, type Analysis, type ClimateSummary } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';
import { StreetPlanSvg } from '../results/StreetPlanSvg';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');

function street(live: boolean): Analysis {
  const base = AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
  const p = base.photo!;
  if (p.status !== 'ok') throw new Error('fixture');
  const photo: Analysis['photo'] = live ? { ...p, model: 'gemini-2.5-flash', sustainability_issues: [],
    observations: [{ class: 'tree', description: 'Sol tarafta mevcut park', certainty: 'high' }, { class: 'asphalt_concrete', description: 'Asfalt ve geçirimsiz yüzeyler', certainty: 'high' }] } : p;
  const climate: ClimateSummary = { source: 'Open-Meteo Historical Weather API (ERA5)', period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 640, summer_precip_mm: 30,
    hottest_month_mean_max_c: 35, coldest_month_mean_min_c: 3, abs_min_c: -5, hot_days_over_30_per_year: 144, aridity_index: 0.4, grid_note: '~25 km ızgara' };
  const measurements = base.measurements.map((m) => (m.key.startsWith('sidewalk_width') ? { ...m, value: 3.5 } : m.key === 'candidate_strip_width' ? { ...m, value: 1.5 } : m.key === 'candidate_area' ? { ...m, value: 30 } : m));
  const plant_candidates = filterPlants(catalog.ok ? catalog.value.plants : [], climate, { mode: 'corridor', candidate_strip_width_m: 1.5, irrigation: 'no', light: 'sun' });
  const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: base.params, measurements, excluded_intervals: [], climate, plant_candidates,
    interventions: catalog.ok ? catalog.value.interventions : [], photo_facts: photoFacts(photo) });
  if (!run.ok) throw new Error('scenarios');
  return { ...base, photo, climate, measurements, plant_candidates, scenarios: run.value.scenarios };
}
const render = (a: Analysis) => renderToString(<ResultsStep analysis={a} />).replaceAll('<!-- -->', '');

describe('sokağa özel tasarım, alternatifler ve şematik plan', () => {
  it('shows the Mevcut durum → Önerilen dönüşüm → Amaç table with photo and climate rows', () => {
    const html = render(street(true));
    expect(html).toContain('Bu sokağa özel tasarım');
    expect(html).toContain('Mevcut durum');
    expect(html).toContain('Sol tarafta mevcut park');
    expect(html).toContain('Biyoçeşitlilik ve mevcut gölgenin korunması');
    expect(html).toContain('Yılda ortalama 144 gün 30 °C üstü');
    expect(html).toContain('Kuraklığa dayanıklı (su ihtiyacı düşük) bitkiler ve damla sulama');
    expect(html).toContain('Yapay zekâ gözlemleri ve iklim verisi hesabı nasıl değiştirdi');
    expect(html).toContain('Geçirimsiz zemin: Asfalt ve geçirimsiz yüzeyler');
  });

  it('labels a mock photo as test data and keeps it out of the design', () => {
    const html = render(street(false));
    expect(html).toContain('deneme verisi');
    expect(html).not.toContain('Yapay zekâ gözlemleri ve iklim');
    expect(html).not.toContain('Geçirimsiz zemin');
  });

  it('compares the alternatives on six criteria without claiming an optimum', () => {
    const html = render(street(true));
    expect(html).toContain('Tasarım alternatiflerinin karşılaştırması');
    for (const label of ['Yeşil alan kazanımı', 'Gölgelendirme potansiyeli', 'Su tüketimi', 'Yaya erişilebilirliği', 'Yağmur suyu yönetimi', 'Uygulanabilirlik ve bakım']) expect(html).toContain(label);
    expect(html).toContain('En dengeli');
    expect(html).toContain('optimum');
    expect(html).not.toContain('TODO(kaynak)');
  });

  it('draws a schematic bird\'s-eye plan from the computed design', () => {
    const html = render(street(true));
    expect(html).toContain('Kuş bakışı şematik sokak planı');
    expect(html).toContain('ölçekli çizim değildir');
    expect(html).toMatch(/<svg[^>]*class="plan-svg"/);
    expect(html).toContain('Ağaç çukuru');
  });
});

const sheet = (analysis: Analysis) => renderToString(<StreetPlanSvg analysis={analysis} />).replaceAll('<!-- -->', '');

describe('peyzaj paftası', () => {
  it('projects every shared tree and pit at its original station and keeps the chosen scenario', () => {
    const a = street(true);
    const plan = streetPlan(a)!;
    const html = sheet(a);
    expect(html).toContain(plan.basis);
    expect(html).toContain(plan.plant_name);
    expect(html).toContain(`${plan.trees_m.length} ağaç`);
    expect(html).toContain('Su geçiren kaplama');
    expect(html).toContain('Ağaç çukuru (en az 1 × 1 m)');
    const drawing = html.split('</svg>')[0]!;
    const centres = [...drawing.matchAll(/transform="translate\(([\d.]+) [\d.]+\) scale\([^)]+\)"/g)].map(m => Number(m[1]));
    const pits = [...drawing.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[^>]*fill="#947055"/g)];
    expect(centres).toHaveLength(plan.trees_m.length);
    expect(pits).toHaveLength(plan.trees_m.length);
    plan.trees_m.forEach((m, i) => {
      expect((centres[i]! - 36) / 778 * plan.length_m).toBeCloseTo(m, 8);
      expect(Number(pits[i]![1]) + Number(pits[i]![2]) / 2).toBeCloseTo(centres[i]!, 8);
      expect(Number(pits[i]![2]) / 778 * plan.length_m).toBeCloseTo(plan.pit_m, 8);
    });
    expect(streetPlan(a)).toEqual(plan);
  });

  it('retains fractional lengths and the unmeasured renewal basis without adding a facade or road width', () => {
    const a = street(false);
    a.scenarios = [];
    for (const m of a.measurements) {
      if (m.key === 'corridor_length') m.value = 74.25;
      if (m.key.startsWith('sidewalk_width') || m.key === 'candidate_strip_width') m.value = null;
    }
    const html = sheet(a);
    expect(html).toContain('74,25 m');
    expect(html).toContain('bugünkü kaldırım ölçülmedi');
    expect(html).toContain('Taşıt yolu (genişlik bilinmiyor)');
    expect(html).toContain('Teorik tasarım');
    expect(html).toContain('Başlangıçtan (m)');
    expect(html).toContain('Bitkili şerit');
    expect(html).not.toMatch(/Bina cephesi|Ağaç çukuru|İşaretlenen engeller|≈ /);
    expect(html.match(/<title>Ağaç · /g)).toHaveLength(streetPlan(a)!.trees_m.length);
  });

  it('lists only in-range exclusions, and keeps unlocated photo observations out of the drawing', () => {
    const a = street(true);
    a.geometry!.excluded_intervals = [
      { start_m: 4, end_m: 6.5, reason: 'Bina girişi' },
      { start_m: 19, end_m: 24, reason: 'Durak' },
      { start_m: 21, end_m: 25, reason: 'Koridor dışında' },
    ];
    if (a.photo?.status !== 'ok') throw new Error('fixture');
    a.photo.obstacles = [{ type: 'direk', description: 'Aydınlatma direği', blocks_pedestrians: 'yes' }];
    const html = sheet(a);
    expect(html).toContain('4–6,5 m');
    expect(html).toContain('19–20 m');
    expect(html).not.toContain('Koridor dışında');
    expect(html).toContain('konumları bilinmediği için çizilmedi');
    expect(html).toContain('Aydınlatma direği');
    const drawing = html.split('</svg>')[0]!;
    expect(drawing).not.toContain('Aydınlatma direği');
    expect(drawing).toContain('<title>Bina girişi</title>');
    expect(drawing.match(/fill="url\(#[^)]*obstacle\)"/g)).toHaveLength(2);
  });

  it('keeps the approximate carriageway and its assumptions separate from the building-to-building measurement', () => {
    const a = street(true);
    a.measurements.push({ key: 'road_width', value: 12, unit: 'm', method: 'map', source: 'test', uncertainty: null, conflict_with: [] });
    const html = sheet(a);
    expect(html).toContain('≈ 5 m');
    expect(html).toContain('Taşıt yolu yaklaşık 5 m (binadan binaya 12 m eksi iki kaldırım)');
    expect(html).not.toContain('≈ 12 m');
  });

  it('draws no green strip or tree key for a narrow sidewalk with no planting option', () => {
    const a = street(false);
    a.plant_candidates = [];
    a.measurements.forEach(m => { if (m.key.startsWith('sidewalk_width')) m.value = 1.2; });
    a.geometry!.excluded_intervals = [{ start_m: 1, end_m: 2, reason: 'Giriş' }];
    const html = sheet(a);
    expect(html).toContain('Mevcut durum');
    expect(html).toContain('1–2 m');
    expect(html).not.toMatch(/Önerilen ağaç|Bitkili şerit|Ağaç merkezleri/);
  });

  it('avoids duplicated SVG ids and omits a drawing without a usable corridor', () => {
    const a = street(true);
    const html = renderToString(<><StreetPlanSvg analysis={a} /><StreetPlanSvg analysis={a} /></>);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(sheet({ ...a, measurements: [] })).toBe('');
    expect(sheet({ ...a, mode: 'polygon' })).toBe('');
  });
});
