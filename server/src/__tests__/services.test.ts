import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClimateService, climatePeriod } from '../services/openMeteo.js';
import { createGeocoder, filterExactStreets, normalizeAddressQuery, placeLabel, streetLabel } from '../services/nominatim.js';
import { DEFAULT_APP_CONTACT } from '../app.js';
import { createAnalysisStore } from '../store.js';
import { loadDemo, saveDemo } from '../services/demo.js';

const location = { lat: 41.234, lon: 32.612, label: null };
describe('C5 external services (no external network)', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'urban2053-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
  it('uses the last ten full calendar years', () => {
    expect(climatePeriod(new Date('2026-12-12T00:00:00Z'))).toEqual({ start: '2016-01-01', end: '2025-12-31' });
  });
  it('returns null on Open-Meteo HTTP failure', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response('', { status: 500 }));
    expect(await createClimateService(fetcher, directory)(location)).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('caches a valid climate daily response by location and period', async () => {
    const daily = { time: ['2016-01-01'], temperature_2m_max: [4], temperature_2m_min: [0],
      precipitation_sum: [1], et0_fao_evapotranspiration: [0.4] };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ daily }));
    const service = createClimateService(fetcher, directory, () => new Date('2026-12-12T00:00:00Z'));
    expect(await service(location)).not.toBeNull();
    expect(await service(location)).not.toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
    const url = String(fetcher.mock.calls[0]?.[0]);
    expect(url).toContain('latitude=41.23');
    expect(url).toContain('models=era5');
    expect(url).toContain('start_date=2016-01-01');
  });
  it('uses a Nominatim contact, caches a result and does not make duplicate calls', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json([{ display_name: 'Karabük', lat: '41.2', lon: '32.6' }]));
    const geocode = createGeocoder('demo@example.invalid', fetcher, directory);
    expect(await geocode('Karabük')).toEqual([{ label: 'Karabük', lat: 41.2, lon: 32.6 }]);
    expect(await geocode('Karabük')).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ 'User-Agent': 'URBAN2053/0.1 (demo@example.invalid)' });
  });
  it('searches with the project address when APP_CONTACT is empty, instead of failing', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json([{ display_name: 'İstanbul', lat: '41.0', lon: '28.9' }]));
    const geocode = createGeocoder(DEFAULT_APP_CONTACT, fetcher, directory + '-default');
    expect(await geocode('istanbul')).toEqual([{ label: 'İstanbul', lat: 41, lon: 28.9 }]);
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ 'User-Agent': `URBAN2053/0.1 (${DEFAULT_APP_CONTACT})` });
  });
  it('cleans Turkish address abbreviations and numbered streets before searching', () => {
    expect(normalizeAddressQuery('ankara yeşilevler 917.cadde')).toBe('ankara yeşilevler 917. Cadde');
    expect(normalizeAddressQuery('  kadıköy  moda cd. ')).toBe('kadıköy moda Cadde');
    expect(normalizeAddressQuery('yeşilevler mah. 12.sk')).toBe('yeşilevler Mahallesi 12. Sokak');
    expect(normalizeAddressQuery('Karabük')).toBe('Karabük');
  });
  it('drops other numbered streets instead of showing them as the address', () => {
    const near = [
      { label: '521. Cadde, Yeşilevler Mahallesi, Yenimahalle, Ankara', lat: 39.9, lon: 32.7 },
      { label: '1917. Cadde, Yenimahalle, Ankara', lat: 39.9, lon: 32.7 },
    ];
    expect(filterExactStreets('ankara yeşilevler 917.cadde', near)).toEqual([]);
    const exact = { label: '917. Cadde, Yeşilevler Mahallesi, Yenimahalle, Ankara', lat: 39.91, lon: 32.71 };
    expect(filterExactStreets('ankara yeşilevler 917.cadde', [...near, exact])).toEqual([exact]);
    expect(filterExactStreets('Karabük', near)).toEqual(near);
  });
  it('searches only in Türkiye with the cleaned query and caches the filtered list', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json([{ display_name: '521. Cadde, Ankara', lat: '39.9', lon: '32.7' }]));
    const geocode = createGeocoder('demo@example.invalid', fetcher, directory + '-tr');
    expect(await geocode('ankara 917.cadde')).toEqual([]);
    const url = new URL(String(fetcher.mock.calls[0]?.[0]));
    expect(url.searchParams.get('countrycodes')).toBe('tr');
    expect(url.searchParams.get('q')).toBe('ankara 917. Cadde');
    expect(await geocode('ankara 917.cadde')).toEqual([]);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('reverse-geocodes a point once to a short place name and caches it', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ address: { suburb: 'Moda', city_district: 'Kadıköy', province: 'İstanbul', road: 'Bahariye Cd.', house_number: '5' } }));
    const geocode = createGeocoder('demo@example.invalid', fetcher, directory);
    expect(await geocode.reverse(40.98712, 29.02634)).toBe('Moda, Kadıköy, İstanbul');
    expect(await geocode.reverse(40.98731, 29.02611)).toBe('Moda, Kadıköy, İstanbul');
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('/reverse?');
    expect(await createGeocoder(undefined, vi.fn<typeof fetch>(), directory + '-none').reverse(1, 1)).toBeNull();
  });
  it('names the clicked street for the search box, asking Nominatim at street zoom', async () => {
    expect(streetLabel({ road: 'Bahariye Caddesi', suburb: 'Moda Mahallesi', city_district: 'Kadıköy', province: 'İstanbul', house_number: '5' })).toBe('Bahariye Caddesi, Moda Mahallesi, Kadıköy, İstanbul');
    expect(streetLabel(undefined)).toBeNull();
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ address: { road: '917. Cadde', suburb: 'Yeşilevler Mahallesi', town: 'Yenimahalle', province: 'Ankara' } }));
    const geocode = createGeocoder('demo@example.invalid', fetcher, directory + '-street');
    expect(await geocode.reverse(39.95, 32.75, 'street')).toBe('917. Cadde, Yeşilevler Mahallesi, Yenimahalle, Ankara');
    expect(new URL(String(fetcher.mock.calls[0]?.[0])).searchParams.get('zoom')).toBe('17');
  });
  it('guesses the street use from the clicked building in the same single request', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ category: 'amenity', type: 'school', address: { road: '917. Cadde', suburb: 'Yeşilevler Mahallesi', town: 'Yenimahalle', province: 'Ankara' } }));
    const geocode = createGeocoder('demo@example.invalid', fetcher, directory + '-info');
    expect(await geocode.streetInfo(39.95, 32.75)).toEqual({ label: '917. Cadde, Yeşilevler Mahallesi, Yenimahalle, Ankara', street_use: 'public_services', street_use_evidence: 'Tıkladığınız yerde okul var.' });
    expect(await geocode.streetInfo(39.95001, 32.75001)).toMatchObject({ street_use: 'public_services' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(new URL(String(fetcher.mock.calls[0]?.[0])).searchParams.get('zoom')).toBe('18');
  });
  it('builds a place name without street details and without repeats', () => {
    expect(placeLabel({ city: 'Karabük', province: 'Karabük', road: 'X' })).toBe('Karabük');
    expect(placeLabel(undefined)).toBeNull();
  });
  it('refuses an unconfigured Nominatim request', async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect(await createGeocoder(undefined, fetcher, directory)('Karabük')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('persists a validated, explicitly labelled demo snapshot and blocks traversal', async () => {
    const analysis = createAnalysisStore().create({ location, mode: 'corridor', goal: 'balanced' });
    const saved = await saveDemo('test', analysis, directory);
    expect(saved.is_demo).toBe(true);
    expect(analysis.is_demo).toBe(false);
    expect(await loadDemo('test', directory)).toEqual(saved);
    expect(await loadDemo('../test', directory)).toBeNull();
    await expect(saveDemo('../test', analysis, directory)).rejects.toThrow();
  });
});
