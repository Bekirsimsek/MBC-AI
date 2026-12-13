import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import { AnalysisSchema, buildScenarios, costEstimate, filterPlants, formatTry, validateCatalog, type Analysis, type ClimateSummary } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';
import { CostCarePlan, parsePrice } from '../results/CostCarePlan';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');

function street(): Analysis {
  const base = AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
  const climate: ClimateSummary = { source: 'Open-Meteo Historical Weather API (ERA5)', period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 640, summer_precip_mm: 30,
    hottest_month_mean_max_c: 35, coldest_month_mean_min_c: 3, abs_min_c: -5, hot_days_over_30_per_year: 144, aridity_index: 0.4, grid_note: '~25 km ızgara' };
  const measurements = base.measurements.map((m) => (m.key.startsWith('sidewalk_width') ? { ...m, value: 3.5 } : m.key === 'candidate_strip_width' ? { ...m, value: 1.5 } : m.key === 'candidate_area' ? { ...m, value: 30 } : m));
  const plant_candidates = filterPlants(catalog.ok ? catalog.value.plants : [], climate, { mode: 'corridor', candidate_strip_width_m: 1.5, irrigation: 'no', light: 'sun' });
  const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: base.params, measurements, excluded_intervals: [], climate, plant_candidates,
    interventions: catalog.ok ? catalog.value.interventions : [], photo_facts: null });
  if (!run.ok) throw new Error('scenarios');
  return { ...base, climate, measurements, plant_candidates, scenarios: run.value.scenarios };
}

describe('maliyet ve bakım takvimi', () => {
  it('shows the care plan on the result and keeps the cost part closed until asked', () => {
    const html = renderToString(<ResultsStep analysis={street()} />).replaceAll('<!-- -->', '');
    expect(html).toContain('Bakım takvimi ve maliyet');
    expect(html).toContain('İlk 3 yılın sulama ve budama takvimi');
    expect(html).toContain('Maliyet hesabını göster (isteğe bağlı)');
    expect(html).not.toContain('OGM 2026 fidan satış kataloğu');
  });

  it('opened: sourced sapling price, unpriced lines and the estimate button', () => {
    const a = street();
    const est = costEstimate(a)!;
    const html = renderToString(<CostCarePlan analysis={a} initialOpen />).replaceAll('<!-- -->', '');
    expect(html).toContain('OGM 2026 fidan satış kataloğu');
    expect(html).toContain(formatTry(686 * est.trees));
    expect(html).toContain('Fiyat yok');
    expect(html).toContain('Boş fiyatları genel verilerle tahmini doldur');
    expect(html).not.toContain('>Tahmin<');
    expect(html).toContain('3. yıl');
    expect(html).toContain('Kim bakacak?');
  });

  it('after the estimate button: labelled estimates with source and caveat, sourced price kept', () => {
    const a = street();
    const est = costEstimate(a, {}, { estimate: true })!;
    const html = renderToString(<CostCarePlan analysis={a} initialOpen initialEstimate />).replaceAll('<!-- -->', '');
    expect(html).toContain('>Tahmin<');
    expect(html).toContain('İller Bankası poz 43.695.1011');
    expect(html).toContain('Dikkat: 40 cm');
    expect(html).toContain('Tahmini toplam');
    expect(html).toContain(formatTry(est.priced_total_try!));
    expect(html).toContain('OGM 2026 fidan satış kataloğu');
  });

  it('renders nothing when there is nothing to build', () => {
    const a = street();
    expect(renderToString(<CostCarePlan analysis={{ ...a, scenarios: [], measurements: [] }} />)).toBe('');
  });

  it('reads Turkish prices and ignores invalid text', () => {
    expect(parsePrice('1.250,50')).toBe(1250.5);
    expect(parsePrice(' 686 ₺')).toBe(686);
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('abc')).toBeNull();
    expect(parsePrice('-3')).toBeNull();
  });
});
