import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CityDataSchema, type CityData } from '@urban2053/shared';
import { cityDirectory, createCitySource } from '../services/cityData.js';
import { CMIP6_MODELS, readTurkeyAssets, warmCities } from '../services/warmCities.js';

const now = new Date('2026-12-13T00:00:00Z');
let dir: string, file: string, old: CityData;
const read = async () => CityDataSchema.parse(JSON.parse(await readFile(file, 'utf8')));
const recover = (fetcher: typeof fetch) => warmCities(['istanbul', '--missing-climate'], fetcher, dir, now);

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'city-test-'));
  file = join(dir, 'istanbul.json');
  old = CityDataSchema.parse(JSON.parse(await readFile(join(cityDirectory, 'istanbul.json'), 'utf8')));
  old.era5 = old.cmip6 = null;
  old.fetched_at = '2026-12-01';
  await writeFile(file, JSON.stringify(old));
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function response(input: string) {
  const q = new URL(input).searchParams;
  const start = Date.parse(q.get('start_date')!), end = Date.parse(q.get('end_date')!);
  const time = Array.from({ length: (end - start) / 86400000 + 1 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
  const era = q.get('models') === 'era5';
  const fields = era ? ['temperature_2m_mean', 'temperature_2m_max', 'precipitation_sum'] : CMIP6_MODELS.map(m => 'temperature_2m_mean_' + m);
  const daily: Record<string, (number | null)[]> = {};
  const daily_units: Record<string, string> = { time: 'iso8601' };
  for (const field of fields) {
    daily_units[field] = field === 'precipitation_sum' ? 'mm' : '°C';
    daily[field] = time.map(t => field === 'temperature_2m_max' ? 30 : t >= '2041' ? 12 : 10);
  }
  return { latitude: 41, longitude: 29, daily: { ...daily, time } as typeof daily & { time: string[] }, daily_units };
}

it('recovers both sources atomically, keeps existing fields and makes a second run offline', async () => {
  const fetcher = vi.fn<typeof fetch>(async input => Response.json(response(String(input))));
  const before = await stat(file);
  expect((await recover(fetcher))[0]?.ok).toBe(true);
  const data = await read();
  expect(data).toMatchObject({ emissions: old.emissions, air_quality: old.air_quality, fetched_at: '2026-12-13' });
  expect(data.era5?.years).toHaveLength(35);
  expect(data.era5?.years.find(y => y.year === 2000)).toMatchObject({ days: 366, hot_days_tx30: 366 });
  expect((await createCitySource(dir).profile('istanbul'))?.projection_models.map(m => m.warming_c)).toEqual([2, 2, 2]);
  expect((await stat(file)).ino).not.toBe(before.ino);
  expect(await readdir(dir)).toEqual(['istanbul.json']);
  await recover(fetcher);
  expect(fetcher.mock.calls.map(([u]) => new URL(String(u)).pathname)).toEqual(['/v1/archive', '/v1/climate', '/v1/climate']);
});

it.each(['timeout', 'connection', 'proxy'])('retains CMIP6 after ERA5 %s and preserves both legacy sources', async error => {
  await recover(async input => {
    if (String(input).includes('/archive')) throw new Error(error);
    return Response.json(response(String(input)));
  });
  const data = await read();
  expect(data.era5).toBeNull();
  expect(data.cmip6).not.toBeNull();
  expect(data.emissions).toEqual(old.emissions);
  expect(data.air_quality).toEqual(old.air_quality);
});

it('saves ERA5 despite a long Retry-After and never retries a rate-limited request early', async () => {
  const fetcher = vi.fn<typeof fetch>(async input => String(input).includes('/climate')
    ? new Response('', { status: 429, headers: { 'Retry-After': '60' } }) : Response.json(response(String(input))));
  expect((await recover(fetcher))[0]?.message).toContain('429');
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect((await read()).era5).not.toBeNull();
  expect((await read()).cmip6).toBeNull();
});

it('retries a short Retry-After once and protects valid data on full refresh failure', async () => {
  const fetcher = vi.fn<typeof fetch>(async input => Response.json(response(String(input))))
    .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '0' } }));
  await recover(fetcher);
  expect(fetcher).toHaveBeenCalledTimes(4);
  const before = await readFile(file, 'utf8');
  await warmCities(['istanbul'], async () => new Response('', { status: 400 }), dir, now);
  expect(await readFile(file, 'utf8')).toBe(before);
});

it.each(['duplicate', 'missing', 'null', 'units', 'short', 'wrongColumn'])('rejects malformed daily data: %s', async fault => {
  await recover(async input => {
    const body = response(String(input));
    const { time } = body.daily;
    const fields = Object.keys(body.daily_units).filter(k => k !== 'time');
    const key = fields[0]!;
    if (fault === 'duplicate') time[1] = time[0]!;
    if (fault === 'missing') time.pop();
    if (fault === 'null') for (const name of fields) body.daily[name]![0] = null;
    if (fault === 'units') for (const name of fields) body.daily_units[name] = '°F';
    if (fault === 'short') for (const name of fields) body.daily[name]!.pop();
    if (fault === 'wrongColumn') {
      body.daily.wrong = body.daily[key]!;
      for (const name of fields) delete body.daily[name];
    }
    return Response.json(body);
  });
  expect(await read()).toEqual(old);
});

it('reports an incomplete model as null without losing other models', async () => {
  await recover(async input => {
    const body = response(String(input));
    if (body.daily.time[0] === '2041-01-01') body.daily['temperature_2m_mean_' + CMIP6_MODELS[0]]!.fill(null, -365);
    return Response.json(body);
  });
  expect((await createCitySource(dir).profile('istanbul'))?.projection_models.map(m => m.warming_c)).toEqual([null, 2, 2]);
});

it('rejects unknown ids and corrupt files before network or overwrite', async () => {
  const fetcher = vi.fn<typeof fetch>();
  await expect(warmCities(['all', 'unknown'], fetcher, dir, now)).rejects.toThrow('şehir');
  await writeFile(file, '{');
  expect((await recover(fetcher))[0]?.ok).toBe(false);
  expect(await readFile(file, 'utf8')).toBe('{');
  expect(fetcher).not.toHaveBeenCalled();
});

it('counts identical Climate TRACE asset IDs once and rejects missing emissions', async () => {
  const asset = { Id: 7, Sector: 'cement', Centroid: { Geometry: [32, 41] }, EmissionsSummary: [{ Gas: 'co2e_100yr', EmissionsQuantity: 12 }] };
  expect(await readTurkeyAssets(async () => Response.json({ assets: [asset, asset] }), 2023)).toHaveLength(1);
  await expect(readTurkeyAssets(async () => Response.json([{ ...asset, EmissionsSummary: [] }]), 2023)).rejects.toThrow();
});
