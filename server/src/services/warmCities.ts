import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { CityDataSchema, sumAssetEmissions, type CityData } from '@urban2053/shared';
import { cityDirectory } from './cityData.js';
import { hasEra, hasProjection, readAir, readEra, readProjection } from './cityClimate.js';
import { publicDataTransport } from './publicDataTransport.js';
export { CMIP6_MODELS } from './cityClimate.js';

/**
 * Refreshes the cached city files from open data. Run by a person (`npm run warm:cities -w server -- istanbul`), never by
 * the app: a handful of requests per city, one city at a time, with pauses for the providers' free-tier limits.
 * Climate TRACE: every asset in Türkiye is read once (paged), then summed inside each province polygon.
 */
export const CITY_LIST: { id: string; name_tr: string; admin: string; lat: number; lon: number }[] = [
  { id: 'istanbul', name_tr: 'İstanbul', admin: 'TUR.40_1', lat: 41.01, lon: 28.98 },
  { id: 'karabuk', name_tr: 'Karabük', admin: 'TUR.43_1', lat: 41.20488, lon: 32.62768 },
  { id: 'ankara', name_tr: 'Ankara', admin: 'TUR.7_1', lat: 39.93, lon: 32.86 },
  { id: 'izmir', name_tr: 'İzmir', admin: 'TUR.41_1', lat: 38.42, lon: 27.14 },
  { id: 'bursa', name_tr: 'Bursa', admin: 'TUR.21_1', lat: 40.19, lon: 29.06 },
  { id: 'antalya', name_tr: 'Antalya', admin: 'TUR.8_1', lat: 36.89, lon: 30.71 },
  { id: 'konya', name_tr: 'Konya', admin: 'TUR.53_1', lat: 37.87, lon: 32.48 },
  { id: 'gaziantep', name_tr: 'Gaziantep', admin: 'TUR.33_1', lat: 37.07, lon: 37.38 },
  { id: 'trabzon', name_tr: 'Trabzon', admin: 'TUR.75_1', lat: 41.0, lon: 39.72 },
];
const CT = 'https://api.climatetrace.org/v6';

type Fetcher = typeof fetch;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function getJson(fetcher: Fetcher, url: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetcher(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
    if (res.status === 200) {
      const body = await res.json() as any;
      if (!body || body.error) throw new Error('Geçersiz yanıt');
      return body;
    }
    await res.body?.cancel();
    const retry = res.headers.get('retry-after');
    const wait = retry === null ? (res.status === 429 ? Infinity : 500)
      : /^\d+$/.test(retry) ? Number(retry) * 1000 : Math.max(0, Date.parse(retry) - Date.now());
    if (attempt || !(res.status === 429 || res.status >= 500) || !(wait <= 2000)) throw new Error('HTTP ' + res.status);
    await sleep(wait);
  }
}

export async function readTurkeyAssets(fetcher: Fetcher, year: number) {
  const assets: { sector: string; centroid: [number, number]; emissions_t: number }[] = [];
  const seen = new Set<number>();
  for (let offset = 0; offset < 100_000; offset += 1000) {
    const body = await getJson(fetcher, `${CT}/assets?countries=TUR&year=${year}&limit=1000&offset=${offset}`);
    const page = body.assets ?? body;
    if (!Array.isArray(page)) throw new Error('Geçersiz envanter');
    const before = assets.length;
    for (const a of page) {
      // Equal-ranked assets can reappear across Climate TRACE page boundaries.
      if (!Number.isInteger(a.Id)) throw new Error('Kimlik eksik');
      if (seen.has(a.Id)) continue;
      seen.add(a.Id);
      const gas = a.EmissionsSummary.filter((s: any) => s.Gas === 'co2e_100yr');
      const point = a.Centroid?.Geometry;
      if (!gas.length || !gas.every((s: any) => Number.isFinite(s.EmissionsQuantity)) ||
          !a.Sector || !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) throw new Error('Eksik envanter');
      assets.push({ sector: a.Sector, centroid: [point[0], point[1]],
        emissions_t: gas.reduce((t: number, s: any) => t + s.EmissionsQuantity, 0) });
    }
    if (page.length < 1000) return assets;
    if (assets.length === before) break;
  }
  throw new Error('Envanter tamamlanamadı');
}

async function save(path: string, data: CityData) {
  const json = JSON.stringify(CityDataSchema.parse(data), null, 1) + '\n';
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, json, { flag: 'wx' });
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

async function cached(path: string, city: typeof CITY_LIST[number]) {
  try {
    const data = CityDataSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    if (data.id !== city.id || data.admin_id !== city.admin || data.location.lat !== city.lat || data.location.lon !== city.lon) {
      throw new Error('Kimlik uyuşmuyor');
    }
    return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function warmCities(ids: string[], fetcher?: Fetcher, directory = cityDirectory, now = new Date()) {
  const missing = ids.includes('--missing-climate');
  const requested = ids.filter(id => id !== '--missing-climate');
  if (!requested.length || requested.some(id => id !== 'all' && !CITY_LIST.some(c => c.id === id))) {
    throw new Error('Bilinmeyen veya eksik şehir kimliği');
  }
  const cities = CITY_LIST.filter(c => requested.includes(c.id) || requested.includes('all'));
  const today = now.toISOString().slice(0, 10);
  const last = now.getUTCFullYear() - 1, year = last - 2;
  const transport = fetcher ?? publicDataTransport(process.env);
  // Reserve one city's maximum minute budget before starting another live refresh.
  let spent = 0;
  const meteo: Fetcher = async (input, init) => {
    const response = await transport(input, init);
    const cost = Number(response.headers.get('x-ratelimit-cost'));
    if (Number.isFinite(cost) && cost > 0) spent += cost;
    return response;
  };
  const trace = fetcher ?? fetch;
  const results: { id: string; ok: boolean; message: string }[] = [];
  let assets: Promise<Awaited<ReturnType<typeof readTurkeyAssets>>> | undefined;
  let nextCity = 0, quota = false;
  await mkdir(directory, { recursive: true });
  for (const city of cities) {
    const id = city.id, path = join(directory, id + '.json');
    try {
      const old = await cached(path, city);
      const data: CityData = old ? structuredClone(old) : {
        id, name_tr: city.name_tr, admin_id: city.admin, location: { lat: city.lat, lon: city.lon }, fetched_at: today,
        emissions: null, air_quality: null, era5: null, cmip6: null,
      };
      const failures: string[] = [];
      async function attempt(source: string, run: () => Promise<void>) {
        try { await run(); } catch (error) {
          const status = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? error.message : 'alınamadı';
          if (status === 'HTTP 429') quota = true;
          failures.push(source + ' ' + status);
        }
      }
      const era = !missing || !hasEra(data.era5, last);
      const cm = !missing || !hasProjection(data.cmip6);
      if ((era || cm) && (quota || spent + 600 > 5000)) {
        results.push({ id, ok: false, message: 'Kota nedeniyle atlandı' });
        continue;
      }
      if ((era || cm) && !fetcher) {
        if (nextCity > Date.now()) await sleep(nextCity - Date.now());
        nextCity = Date.now() + 61_000;
      }
      const get = (url: string) => getJson(meteo, url);
      if (era) await attempt('ERA5', async () => { data.era5 = await readEra(city, last, get); });
      if (cm) await attempt('CMIP6', async () => {
        const updated = await readProjection(city, get);
        const previous = data.cmip6;
        if (previous) {
          for (const [model, rows] of Object.entries(previous.models)) {
            if (rows && !updated.models[model]) {
              if (!isDeepStrictEqual(previous.grid, updated.grid)) throw new Error('Izgara değişti');
              updated.models[model] = rows;
            }
          }
        }
        data.cmip6 = updated;
      });
      if (!missing) {
        await attempt('CAMS', async () => { data.air_quality = await readAir(city, last, get); });
        await attempt('Climate TRACE', async () => {
          assets ??= readTurkeyAssets(trace, year);
          const inventory = await assets;
          const geo = await getJson(trace, `${CT}/admins/${city.admin}/geojson`);
          const polygons = (geo.features ?? [geo]).flatMap((f: any) => {
            if (f.properties?.gadm_id !== city.admin) throw new Error('İl uyuşmuyor');
            return f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
          });
          const totals = sumAssetEmissions(inventory, polygons);
          if (!totals.asset_count || !Object.values(totals.by_sector_t).some(t => t > 0)) throw new Error('Boş envanter');
          data.emissions = { year, gas: 'co2e_100yr', ...totals };
        });
      }
      const changed = old ? !isDeepStrictEqual(old, data) : Boolean(data.emissions || data.air_quality || data.era5 || data.cmip6);
      if (changed) await save(path, { ...data, fetched_at: today });
      const partial = data.cmip6 && Object.values(data.cmip6.models).some(m => !m);
      results.push({ id, ok: !failures.length, message: [changed ? 'güncellendi' : 'değişmedi',
        ...(partial ? ['CMIP6 kısmi'] : []), ...failures].join(', ') });
    } catch { results.push({ id, ok: false, message: 'Şehir dosyası okunamadı veya kaydedilemedi' }); }
  }
  return results;
}
