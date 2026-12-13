import { describe, expect, it } from 'vitest';
import {
  aggregateAirMonths, aggregateCmip6Years, aggregateEra5Years, annualAirMean, buildCityProfile, checkCityPlan, CITY_ACTIONS,
  cityFactLines, emissionGroupOf, pointInMultiPolygon, ruleCityPlan, sumAssetEmissions, AiCityPlanSchema, CityDataSchema, type CityData,
} from '../index.js';

const days = (year: number) => (year % 4 === 0 ? 366 : 365);
function era5(warm = 0.8) {
  const years = [];
  for (let y = 1991; y <= 2025; y++) years.push({ year: y, temp_mean_c: y > 2015 ? 15 + warm : 15, hot_days_tx30: y > 2015 ? 40 : 30, precip_mm: y > 2015 ? 500 : 600, days: days(y), missing_days: 0 });
  return { grid: { lat: 41, lon: 29 }, years };
}
const months = (pm25: number) => Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: 720, valid_hours: { pm2_5: 720, pm10: 720, nitrogen_dioxide: 720, ozone: 720 }, pm2_5_ugm3: pm25, pm10_ugm3: 14, no2_ugm3: 30, o3_ugm3: 60 }));
function cmip(delta: number) {
  const rows = [];
  for (let y = 1991; y <= 2020; y++) rows.push({ year: y, temp_mean_c: 14, days: days(y), valid_days: days(y) });
  for (let y = 2041; y <= 2050; y++) rows.push({ year: y, temp_mean_c: 14 + delta, days: days(y), valid_days: days(y) });
  return rows;
}
const base: CityData = CityDataSchema.parse({
  id: 'test', name_tr: 'Deneme', admin_id: 'TUR.0_1', location: { lat: 41, lon: 29 }, fetched_at: '2026-12-13',
  emissions: { year: 2023, gas: 'co2e_100yr', asset_count: 3, by_sector_t: { 'road-transportation': 6e6, 'residential-onsite-fuel-usage': 3e6, cement: 1e6, 'international-aviation': 9e6, removals: -5e5 } },
  era5: era5(), air_quality: { year: 2025, grid: { lat: 41, lon: 29 }, months: months(20) },
  cmip6: { grid: { lat: 41, lon: 29 }, models: { A: cmip(1.5), B: cmip(2.5), C: null } },
});

describe('city report profile', () => {
  it('groups emissions, leaving out international transport and sinks', () => {
    const p = buildCityProfile(base);
    const total = p.indicators.find((i) => i.key === 'emissions_total')!;
    expect(total.value).toBe(10);
    expect(total.period).toBe('2023');
    expect(total.source).toBe('climate_trace');
    expect(p.emission_groups.map((g) => g.group)).toEqual(['transport', 'buildings', 'industry']);
    expect(p.emission_groups[0]!.share).toBeCloseTo(0.6);
    expect(p.challenges).toContain('emissions_transport');
    expect(p.challenges).toContain('emissions_buildings');
    expect(emissionGroupOf('international-aviation')).toBeNull();
    expect(emissionGroupOf('net-forest-land')).toBeNull();
  });
  it('grades air against the WHO 2021 guideline and interim targets', () => {
    const p = buildCityProfile(base);
    const pm25 = p.indicators.find((i) => i.key === 'pm2_5')!;
    expect(pm25.value).toBe(20);
    expect(pm25.level).toBe('poor');
    expect(p.indicators.find((i) => i.key === 'pm10')!.level).toBe('good');
    expect(p.indicators.find((i) => i.key === 'no2')!.level).toBe('poor');
    expect(p.challenges).toEqual(expect.arrayContaining(['air_pm2_5', 'air_no2']));
    expect(p.challenges).not.toContain('air_pm10');
  });
  it('leaves the annual air mean unknown when a month is missing (never 0)', () => {
    const m = months(8);
    m[3] = { ...m[3]!, valid_hours: { ...m[3]!.valid_hours, pm2_5: 100 } };
    expect(annualAirMean(m, 'pm2_5')).toBeNull();
    expect(annualAirMean(months(8), 'pm2_5')).toBe(8);
  });
  it('compares the last decade with the 1991–2020 normal', () => {
    const p = buildCityProfile(base);
    const w = p.indicators.find((i) => i.key === 'warming')!;
    // Normal 1991–2020 includes five warm years: mean 15 + 0.8 * 5/30.
    expect(w.value).toBeCloseTo(0.7, 1);
    expect(w.period).toBe('2016–2025 / 1991–2020');
    expect(p.challenges).toEqual(expect.arrayContaining(['warming', 'heat', 'drying']));
  });
  it('averages model projections and keeps unknown models out', () => {
    const p = buildCityProfile(base);
    expect(p.indicators.find((i) => i.key === 'projected_warming')!.value).toBe(2);
    expect(p.projection_models.find((m) => m.model === 'C')!.warming_c).toBeNull();
    expect(p.challenges).toContain('projected_heat');
  });
  it('shows unknown indicators as Bilinmiyor when a source is missing', () => {
    const p = buildCityProfile({ ...base, era5: null, air_quality: null, cmip6: null, emissions: null });
    expect(p.indicators.find((i) => i.key === 'emissions_total')!.display).toBe('Bilinmiyor');
    expect(p.challenges).toEqual([]);
  });
});

describe('city plan checks', () => {
  const p = buildCityProfile(base);
  it('rule plan uses only listed actions that answer measured challenges, and passes its own checks', () => {
    const plan = ruleCityPlan(p);
    expect(AiCityPlanSchema.safeParse(plan).success).toBe(true);
    const challenges = new Set(p.challenges);
    for (const a of plan.actions) expect(CITY_ACTIONS.find((x) => x.id === a.action_id)!.addresses.some((c) => challenges.has(c))).toBe(true);
    expect(checkCityPlan({ ...plan, situation: 'Durum metni.', actions: plan.actions.map((a) => ({ ...a, rationale: 'Gerekçe.' })) }, p)).toEqual([]);
  });
  it('rejects digits, unknown basis, duplicates and actions that answer nothing measured', () => {
    const answer = { situation: 'Emisyon yüzde altmış, yani 60.', actions: [
      { action_id: 'transit_walk_bike' as const, phase: 'short' as const, rationale: 'Ulaşım büyük.', basis: ['emissions_transport' as const] },
      { action_id: 'transit_walk_bike' as const, phase: 'short' as const, rationale: 'Tekrar.', basis: ['emissions_transport' as const] },
      { action_id: 'waste_methane' as const, phase: 'short' as const, rationale: 'Atık.', basis: ['emissions_waste' as const] },
    ] };
    const issues = checkCityPlan(answer, p).join(' ');
    expect(issues).toContain('rakam');
    expect(issues).toContain('birden fazla');
    expect(issues).toContain('waste_methane');
    expect(issues).toContain('bilinmeyen');
  });
  it('the response schema rejects an action outside the closed list', () => {
    expect(AiCityPlanSchema.safeParse({ situation: 'x', actions: [{ action_id: 'build_highway', phase: 'short', rationale: 'x', basis: ['pm2_5'] }, { action_id: 'clean_fleet', phase: 'short', rationale: 'x', basis: ['pm2_5'] }, { action_id: 'clean_power', phase: 'short', rationale: 'x', basis: ['pm2_5'] }] }).success).toBe(false);
  });
  it('fact lines carry each indicator with its key, period and source', () => {
    const lines = cityFactLines(p).join('\n');
    expect(lines).toContain('[pm2_5]');
    expect(lines).toContain('Climate TRACE');
    expect(lines).toContain('2016–2025');
  });
});

describe('aggregation of provider responses', () => {
  it('ERA5 daily rows become yearly rows with hot days and missing days', () => {
    const rows = aggregateEra5Years({ time: ['2024-01-01', '2024-07-01', '2024-07-02', '2025-01-01'], temperature_2m_mean: [5, 25, null, 6], temperature_2m_max: [8, 31, 33, 9], precipitation_sum: [2, 0, 0, 1.5] });
    expect(rows).toEqual([
      { year: 2024, temp_mean_c: 15, hot_days_tx30: 1, precip_mm: 2, days: 3, missing_days: 1 },
      { year: 2025, temp_mean_c: 6, hot_days_tx30: 0, precip_mm: 1.5, days: 1, missing_days: 0 },
    ]);
  });
  it('hourly air quality becomes monthly means of valid hours', () => {
    const rows = aggregateAirMonths({ time: ['2025-01-01T00:00', '2025-01-01T01:00', '2025-02-01T00:00'], pm2_5: [10, null, 4], pm10: [20, 30, 8], nitrogen_dioxide: [5, 7, 1], ozone: [null, null, null] });
    expect(rows[0]).toMatchObject({ month: 1, hours: 2, valid_hours: { pm2_5: 1, pm10: 2 }, pm2_5_ugm3: 10, pm10_ugm3: 25, o3_ugm3: null });
  });
  it('CMIP6 model columns become yearly rows; a missing model is null', () => {
    const out = aggregateCmip6Years({ time: ['2041-01-01', '2041-01-02'], temperature_2m_mean_A: [10, 12] }, ['A', 'B']);
    expect(out.A).toEqual([{ year: 2041, temp_mean_c: 11, days: 2, valid_days: 2 }]);
    expect(out.B).toBeNull();
  });
  it('sums asset emissions inside a province polygon (hole excluded)', () => {
    const square = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]];
    expect(pointInMultiPolygon([5, 5], [square])).toBe(false);
    const r = sumAssetEmissions([
      { sector: 'cement', centroid: [1, 1], emissions_t: 100.4 }, { sector: 'cement', centroid: [2, 2], emissions_t: 50 },
      { sector: 'cement', centroid: [5, 5], emissions_t: 999 }, { sector: 'cement', centroid: [20, 20], emissions_t: 999 }, { sector: 'cement', centroid: null, emissions_t: 1 },
    ], [square]);
    expect(r).toEqual({ asset_count: 2, by_sector_t: { cement: 150 } });
  });
});
