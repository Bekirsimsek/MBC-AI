import { describe, expect, it } from 'vitest';
import { ClimateSummarySchema, summarizeClimate, type OpenMeteoDaily } from '../index.js';

const period = { start: '2021-01-01', end: '2022-12-31' };

/** Two full synthetic years with known values (see expectations below). */
function syntheticDaily(): OpenMeteoDaily {
  const daily: OpenMeteoDaily = {
    time: [],
    temperature_2m_max: [],
    temperature_2m_min: [],
    precipitation_sum: [],
    et0_fao_evapotranspiration: [],
  };
  for (let d = new Date(Date.UTC(2021, 0, 1)); d.getUTCFullYear() < 2023; d.setUTCDate(d.getUTCDate() + 1)) {
    const month = d.getUTCMonth() + 1;
    const iso = d.toISOString().slice(0, 10);
    daily.time.push(iso);
    daily.temperature_2m_max.push(month === 7 ? 32 : 20);
    daily.temperature_2m_min.push(iso === '2022-02-10' ? -8 : month === 1 ? -3 : 5);
    daily.precipitation_sum.push(1);
    daily.et0_fao_evapotranspiration.push(2);
  }
  return daily;
}

describe('T13 · climate indicators', () => {
  it('known averages from a fixed 2-year synthetic series', () => {
    const s = summarizeClimate(syntheticDaily(), period);
    expect(ClimateSummarySchema.safeParse(s).success).toBe(true);
    expect(s.annual_precip_mm).toBe(365);
    expect(s.summer_precip_mm).toBe(92); // June–August
    expect(s.hottest_month_mean_max_c).toBe(32); // July
    expect(s.coldest_month_mean_min_c).toBe(-3); // January
    expect(s.abs_min_c).toBe(-8);
    expect(s.hot_days_over_30_per_year).toBe(31);
    expect(s.aridity_index).toBe(0.5); // 365 / 730
    expect(s.period).toEqual(period);
    expect(s.source).toBe('Open-Meteo Historical Weather API (ERA5)');
    expect(s.grid_note).toMatch(/25 km/);
  });

  it('more than 10 % missing days makes the affected indicators null', () => {
    const daily = syntheticDaily();
    const n = daily.time.length;
    const missing = Math.ceil(n * 0.11);
    for (let i = 0; i < missing; i++) daily.precipitation_sum[i] = null;
    const s = summarizeClimate(daily, period);
    expect(s.annual_precip_mm).toBeNull();
    expect(s.aridity_index).toBeNull();
    // Temperature indicators do not depend on precipitation and stay known.
    expect(s.abs_min_c).toBe(-8);
    expect(s.hottest_month_mean_max_c).toBe(32);
  });

  it('up to 10 % missing days keeps the indicator and does not pull the total down', () => {
    const daily = syntheticDaily();
    const missing = Math.floor(daily.time.length * 0.1);
    for (let i = 0; i < missing; i++) daily.precipitation_sum[i * 7] = null;
    expect(summarizeClimate(daily, period).annual_precip_mm).toBe(365);
  });

  it('a month with too many gaps makes the monthly indicator null', () => {
    const daily = syntheticDaily();
    daily.time.forEach((t, i) => {
      if (t.slice(5, 7) === '07') daily.temperature_2m_max[i] = null;
    });
    const s = summarizeClimate(daily, period);
    expect(s.hottest_month_mean_max_c).toBeNull();
    // July is ~8.5 % of all days, so the yearly hot-day count is still computed from the rest.
    expect(s.hot_days_over_30_per_year).toBe(0);
  });

  it('empty or malformed input gives nulls, never invented values', () => {
    const s = summarizeClimate(
      { time: ['not-a-date'], temperature_2m_max: [null], temperature_2m_min: [null], precipitation_sum: [null], et0_fao_evapotranspiration: [null] },
      period,
    );
    expect(s.annual_precip_mm).toBeNull();
    expect(s.abs_min_c).toBeNull();
    expect(s.hot_days_over_30_per_year).toBeNull();
  });
});
