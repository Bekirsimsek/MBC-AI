import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { aggregateAirMonths, aggregateCmip6Years, aggregateEra5Years, CityDataSchema, sumAssetEmissions, type CityData } from '@urban2053/shared';
import { cityDirectory } from './cityData.js';

/**
 * Refreshes the cached city files from open data. Run by a person (`npm run warm:cities -w server -- istanbul`), never by
 * the app: a handful of requests per city, one city at a time, with pauses for the providers' free-tier limits.
 * Climate TRACE: every asset in Türkiye is read once (paged), then summed inside each province polygon.
 */
export const CITY_LIST: { id: string; name_tr: string; admin: string; lat: number; lon: number }[] = [
  { id: 'istanbul', name_tr: 'İstanbul', admin: 'TUR.40_1', lat: 41.01, lon: 28.98 },
  { id: 'ankara', name_tr: 'Ankara', admin: 'TUR.7_1', lat: 39.93, lon: 32.86 },
  { id: 'izmir', name_tr: 'İzmir', admin: 'TUR.41_1', lat: 38.42, lon: 27.14 },
  { id: 'bursa', name_tr: 'Bursa', admin: 'TUR.21_1', lat: 40.19, lon: 29.06 },
  { id: 'antalya', name_tr: 'Antalya', admin: 'TUR.8_1', lat: 36.89, lon: 30.71 },
  { id: 'konya', name_tr: 'Konya', admin: 'TUR.53_1', lat: 37.87, lon: 32.48 },
  { id: 'gaziantep', name_tr: 'Gaziantep', admin: 'TUR.33_1', lat: 37.07, lon: 37.38 },
  { id: 'trabzon', name_tr: 'Trabzon', admin: 'TUR.75_1', lat: 41.0, lon: 39.72 },
];
export const CMIP6_MODELS = ['EC_Earth3P_HR', 'MPI_ESM1_2_XR', 'MRI_AGCM3_2_S'];
const CT = 'https://api.climatetrace.org/v6';

type Fetcher = typeof fetch;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function getJson(fetcher: Fetcher, url: string): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
    const body = await res.json().catch(() => null) as any;
    if (res.ok && body && !body.error) return body;
    if (res.status === 429 || body?.error) { await sleep(65_000); continue; }
    throw new Error('HTTP ' + res.status);
  }
  throw new Error('rate limit');
}

export async function readTurkeyAssets(fetcher: Fetcher, year: number) {
  const assets: { sector: string; centroid: [number, number] | null; emissions_t: number }[] = [];
  for (let offset = 0; offset < 100_000; offset += 1000) {
    const body = await getJson(fetcher, `${CT}/assets?countries=TUR&year=${year}&limit=1000&offset=${offset}`);
    const page = (body.assets ?? body) as any[];
    for (const a of page) {
      const e = (a.EmissionsSummary ?? []).filter((s: any) => s.Gas === 'co2e_100yr').reduce((t: number, s: any) => t + (s.EmissionsQuantity ?? 0), 0);
      assets.push({ sector: a.Sector, centroid: a.Centroid?.Geometry ?? null, emissions_t: e });
    }
    if (page.length < 1000) break;
  }
  return assets;
}

export async function warmCity(city: (typeof CITY_LIST)[number], fetcher: Fetcher, assets: Awaited<ReturnType<typeof readTurkeyAssets>> | null, year: number, today: string): Promise<CityData> {
  let emissions: CityData['emissions'] = null;
  if (assets) {
    const geo = await getJson(fetcher, `${CT}/admins/${city.admin}/geojson`);
    const polygons: number[][][][] = (geo.features ?? [geo]).flatMap((f: any) => (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]));
    emissions = { year, gas: 'co2e_100yr', ...sumAssetEmissions(assets, polygons) };
  }
  const last = Number(today.slice(0, 4)) - 1;
  const era = await getJson(fetcher, `https://archive-api.open-meteo.com/v1/archive?latitude=${city.lat}&longitude=${city.lon}&start_date=1991-01-01&end_date=${last}-12-31&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum&models=era5&timezone=Europe%2FIstanbul`);
  await sleep(20_000);
  const aq = await getJson(fetcher, `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}&start_date=${last}-01-01&end_date=${last}-12-31&hourly=pm2_5,pm10,nitrogen_dioxide,ozone&timezone=Europe%2FIstanbul`);
  await sleep(5_000);
  const cm = await getJson(fetcher, `https://climate-api.open-meteo.com/v1/climate?latitude=${city.lat}&longitude=${city.lon}&start_date=1991-01-01&end_date=2050-12-31&models=${CMIP6_MODELS.join(',')}&daily=temperature_2m_mean,temperature_2m_max`);
  return CityDataSchema.parse({
    id: city.id, name_tr: city.name_tr, admin_id: city.admin, location: { lat: city.lat, lon: city.lon }, fetched_at: today, emissions,
    era5: { grid: { lat: era.latitude, lon: era.longitude }, years: aggregateEra5Years(era.daily) },
    air_quality: { year: last, grid: { lat: aq.latitude, lon: aq.longitude }, months: aggregateAirMonths(aq.hourly) },
    cmip6: { grid: { lat: cm.latitude, lon: cm.longitude }, models: aggregateCmip6Years(cm.daily, CMIP6_MODELS) },
  });
}

export async function warmCities(ids: string[], fetcher: Fetcher = fetch, directory = cityDirectory, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4)) - 3; // Climate TRACE publishes with a lag; the year before last is not always complete.
  const cities = CITY_LIST.filter((c) => ids.includes(c.id) || ids.includes('all'));
  const assets = await readTurkeyAssets(fetcher, year).catch(() => null);
  await mkdir(directory, { recursive: true });
  const results: { id: string; ok: boolean; message: string }[] = [];
  for (const city of cities) {
    try {
      const data = await warmCity(city, fetcher, assets, year, today);
      await writeFile(join(directory, city.id + '.json'), JSON.stringify(data, null, 1) + '\n', 'utf8');
      results.push({ id: city.id, ok: true, message: 'güncellendi' + (assets ? '' : ' (emisyon alınamadı)') });
    } catch { results.push({ id: city.id, ok: false, message: 'alınamadı' }); }
    await sleep(60_000);
  }
  return results;
}
