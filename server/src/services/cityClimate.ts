import {
  aggregateAirMonths, aggregateCmip6Years, aggregateEra5Years, NORMAL_PERIOD, PROJECTION_PERIOD, type CityData,
} from '@urban2053/shared';

export const CMIP6_MODELS = ['EC_Earth3P_HR', 'MPI_ESM1_2_XR', 'MRI_AGCM3_2_S'];
type Location = CityData['location'];
type Get = (url: string) => Promise<any>;
const day = 86_400_000;

function grid(response: any, city: Location) {
  const { latitude: lat, longitude: lon } = response;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(city.lat - lat) > 1 || Math.abs(city.lon - lon) > 1) {
    throw new Error('Geçersiz ızgara');
  }
  return { lat, lon };
}

// Compare the ordered calendar, including leap days. A row count alone misses duplicate dates.
function calendar(time: unknown, start: number, end: number, hourly = false) {
  const from = Date.UTC(start, 0), step = hourly ? day / 24 : day;
  const size = (Date.UTC(end + 1, 0) - from) / step;
  if (!Array.isArray(time) || time.length !== size ||
      time.some((t, i) => t !== new Date(from + i * step).toISOString().slice(0, hourly ? 16 : 10))) {
    throw new Error('Eksik veya sırasız tarih');
  }
}

function column(block: any, units: any, key: string, unit: string) {
  const values = block[key];
  if (units?.time !== 'iso8601' || units[key] !== unit || !Array.isArray(values) || values.length !== block.time.length ||
      !values.every(v => Number.isFinite(v) && (unit === '°C' || v >= 0))) throw new Error('Eksik değer veya yanlış birim');
}

export async function readEra(city: Location, last: number, get: Get): Promise<NonNullable<CityData['era5']>> {
  const data = await get(`https://archive-api.open-meteo.com/v1/archive?latitude=${city.lat}&longitude=${city.lon}&start_date=1991-01-01&end_date=${last}-12-31&daily=temperature_2m_mean,temperature_2m_max,precipitation_sum&models=era5&timezone=Europe%2FIstanbul`);
  calendar(data.daily.time, NORMAL_PERIOD.start, last);
  column(data.daily, data.daily_units, 'temperature_2m_mean', '°C');
  column(data.daily, data.daily_units, 'temperature_2m_max', '°C');
  column(data.daily, data.daily_units, 'precipitation_sum', 'mm');
  return { grid: grid(data, city), years: aggregateEra5Years(data.daily) };
}

export async function readAir(city: Location, year: number, get: Get) {
  const data = await get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}&start_date=${year}-01-01&end_date=${year}-12-31&hourly=pm2_5,pm10,nitrogen_dioxide,ozone&timezone=Europe%2FIstanbul`);
  calendar(data.hourly.time, year, year, true);
  for (const key of ['pm2_5', 'pm10', 'nitrogen_dioxide', 'ozone']) column(data.hourly, data.hourly_units, key, 'μg/m³');
  return { year, grid: grid(data, city), months: aggregateAirMonths(data.hourly) };
}

export async function readProjection(city: Location, get: Get): Promise<NonNullable<CityData['cmip6']>> {
  const blocks = [];
  for (const { start, end } of [NORMAL_PERIOD, PROJECTION_PERIOD]) {
    const data = await get(`https://climate-api.open-meteo.com/v1/climate?latitude=${city.lat}&longitude=${city.lon}&start_date=${start}-01-01&end_date=${end}-12-31&models=${CMIP6_MODELS.join(',')}&daily=temperature_2m_mean`);
    calendar(data.daily.time, start, end);
    blocks.push(data);
  }
  const [base, future] = blocks;
  const cell = grid(base, city), other = grid(future, city);
  if (cell.lat !== other.lat || cell.lon !== other.lon) throw new Error('Farklı model ızgaraları');
  const models: NonNullable<CityData['cmip6']>['models'] = {};
  for (const model of CMIP6_MODELS) {
    const key = 'temperature_2m_mean_' + model;
    try {
      for (const b of blocks) column(b.daily, b.daily_units, key, '°C');
    } catch {
      // Never let a missing year pass as a complete decade, or impute from another model.
      models[model] = null;
      continue;
    }
    models[model] = aggregateCmip6Years({
      time: base.daily.time.concat(future.daily.time), [key]: base.daily[key].concat(future.daily[key]),
    }, [model])[model]!;
  }
  if (!Object.values(models).some(Boolean)) throw new Error('Tam model yok');
  return { grid: cell, models };
}

type Year = { year: number; days: number; temp_mean_c: number | null };
function complete(rows: Year[], start: number, end: number) {
  const years = new Set<number>();
  for (const row of rows) {
    if (row.year < start || row.year > end) continue;
    if (years.has(row.year) || row.temp_mean_c === null ||
        row.days !== (Date.UTC(row.year + 1, 0) - Date.UTC(row.year, 0)) / day) return false;
    years.add(row.year);
  }
  return years.size === end - start + 1;
}

export function hasEra(era: CityData['era5'], last: number) {
  return era && complete(era.years, NORMAL_PERIOD.start, last) && era.years.every(y => !y.missing_days && y.hot_days_tx30 <= y.days);
}

export function hasProjection(cm: CityData['cmip6']) {
  // Explicit null means checked but unavailable. Full refresh rechecks those models.
  return cm && CMIP6_MODELS.some(m => cm.models[m]) && CMIP6_MODELS.every(m => {
    const rows = cm.models[m];
    return rows === null || (rows && rows.every(y => y.valid_days === y.days) &&
      complete(rows, NORMAL_PERIOD.start, NORMAL_PERIOD.end) && complete(rows, PROJECTION_PERIOD.start, PROJECTION_PERIOD.end));
  });
}
