/**
 * C7 · Climate summary from the Open-Meteo archive "daily" block (ERA5). Pure: the server (P2) fetches the data.
 * An indicator is null when more than 10 % of the days it needs are missing. No value is ever invented.
 */
import { CLIMATE_SOURCE, type ClimateSummary, type OpenMeteoDaily } from './schemas.js';

/** Above this share of missing days an indicator is unknown (docs/plan.md). */
export const MAX_MISSING_SHARE = 0.1;
export const HOT_DAY_THRESHOLD_C = 30;
export const GRID_NOTE = '~25 km ızgara, kentsel mikroklima yansımaz';

const SUMMER_MONTHS = new Set([6, 7, 8]);

interface Day {
  year: number;
  month: number;
  tmax: number | null;
  tmin: number | null;
  precip: number | null;
  et0: number | null;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round = (v: number | null, digits = 1): number | null => {
  if (v === null) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** Reads YYYY-MM-DD without Date (pure, timezone free). Invalid dates are skipped. */
function toDays(daily: OpenMeteoDaily): Day[] {
  const days: Day[] = [];
  const time = Array.isArray(daily?.time) ? daily.time : [];
  time.forEach((t, i) => {
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(t);
    if (!match) return;
    const pick = (arr: (number | null)[] | undefined): number | null => {
      const v = arr?.[i];
      return isNum(v) ? v : null;
    };
    days.push({
      year: Number(match[1]),
      month: Number(match[2]),
      tmax: pick(daily.temperature_2m_max),
      tmin: pick(daily.temperature_2m_min),
      precip: pick(daily.precipitation_sum),
      et0: pick(daily.et0_fao_evapotranspiration),
    });
  });
  return days;
}

/** Values of one variable, or null when the subset is empty or more than 10 % of it is missing. */
function valuesOf(days: Day[], key: 'tmax' | 'tmin' | 'precip' | 'et0'): number[] | null {
  if (days.length === 0) return null;
  const values = days.map((d) => d[key]).filter(isNum);
  if ((days.length - values.length) / days.length > MAX_MISSING_SHARE) return null;
  return values;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Yearly total of a daily variable over a subset of days. Missing days (≤ 10 %) are filled with the subset's mean
 * daily value, so a few gaps do not pull the total down. Equals sum / years when nothing is missing.
 */
function yearlyTotal(subset: Day[], key: 'precip' | 'et0', years: number): number | null {
  const values = valuesOf(subset, key);
  if (!values || values.length === 0 || years === 0) return null;
  return (mean(values) * subset.length) / years;
}

/** Mean of a variable per calendar month (all years pooled); null if any month is unknown or absent. */
function monthlyMeans(days: Day[], key: 'tmax' | 'tmin'): number[] | null {
  const means: number[] = [];
  for (let m = 1; m <= 12; m++) {
    const values = valuesOf(
      days.filter((d) => d.month === m),
      key,
    );
    if (!values || values.length === 0) return null;
    means.push(mean(values));
  }
  return means;
}

export function summarizeClimateImpl(daily: OpenMeteoDaily, period: { start: string; end: string }): ClimateSummary {
  const days = toDays(daily);
  const years = new Set(days.map((d) => d.year)).size;

  const annualPrecip = yearlyTotal(days, 'precip', years);
  const summerPrecip = yearlyTotal(
    days.filter((d) => SUMMER_MONTHS.has(d.month)),
    'precip',
    years,
  );
  const annualEt0 = yearlyTotal(days, 'et0', years);

  const tmaxMonthly = monthlyMeans(days, 'tmax');
  const tminMonthly = monthlyMeans(days, 'tmin');

  const tmin = valuesOf(days, 'tmin');
  const absMin = tmin && tmin.length > 0 ? Math.min(...tmin) : null;

  const tmax = valuesOf(days, 'tmax');
  const hotDays =
    tmax && tmax.length > 0 && years > 0
      ? ((tmax.filter((t) => t > HOT_DAY_THRESHOLD_C).length / tmax.length) * days.length) / years
      : null;

  const aridity = annualPrecip !== null && annualEt0 !== null && annualEt0 > 0 ? annualPrecip / annualEt0 : null;

  return {
    source: CLIMATE_SOURCE,
    period: { start: period.start, end: period.end },
    annual_precip_mm: round(annualPrecip),
    summer_precip_mm: round(summerPrecip),
    hottest_month_mean_max_c: round(tmaxMonthly ? Math.max(...tmaxMonthly) : null),
    coldest_month_mean_min_c: round(tminMonthly ? Math.min(...tminMonthly) : null),
    abs_min_c: round(absMin),
    hot_days_over_30_per_year: round(hotDays),
    aridity_index: round(aridity, 2),
    grid_note: GRID_NOTE,
  };
}
