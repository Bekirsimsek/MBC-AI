import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import { AnalysisSchema, buildScenarios, filterPlants, photoFacts, ecoCard, streetPlan, validateCatalog, type Analysis, type ClimateSummary } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';
import { EcoCard } from '../results/EcoCard';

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

describe('ekolojik karne', () => {
  it('shows shade, carbon, rain water and pollinator tiles on the street result, labelled as an estimate with sources', () => {
    const a = street(false);
    const html = render(a);
    expect(html).toContain('Ekolojik karne');
    for (const label of ['Gölge', 'Karbon', 'Yağmur suyu', 'Tozlaşma desteği']) expect(html).toContain(label);
    expect(html).toContain('Tahmin');
    expect(html).toContain('Nowak vd. 2013');
    expect(html).toContain('3-30-300');
    const card = ecoCard(a)!;
    expect(card.numbers.tree_count).toBe(streetPlan(a)!.trees_m.length);
    // 640 mm × soft area / 1000, rounded
    expect(html).toContain(`Yılda ~${card.numbers.rain_m3_per_year} m³`);
  });

  it('writes "Bilinmiyor" instead of 0 when the precipitation is unknown', () => {
    const a = street(false);
    const html = renderToString(<EcoCard analysis={{ ...a, climate: { ...a.climate!, annual_precip_mm: null } }} />);
    expect(html).toContain('Bilinmiyor');
    expect(html).toContain('Yıllık yağış verisi alınamadığı');
  });
});
