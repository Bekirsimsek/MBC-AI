import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import { AnalysisSchema, buildScenarios, filterPlants, photoFacts, validateCatalog, type Analysis, type ClimateSummary } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';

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
