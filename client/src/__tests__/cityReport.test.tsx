import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import izmir from '../../../server/data/cities/izmir.json' with { type: 'json' };
import { buildCityProfile, CityDataSchema, ruleCityPlan, toCityPlan, type CityData } from '@urban2053/shared';

vi.mock('../map/MapView', () => ({ MapView: () => <div>Harita</div> }));
vi.mock('../map/DrawingMap', () => ({ DrawingMap: () => <div>Çizim haritası</div> }));

import { App } from '../App';
import { CityReportView, EmissionsBlock, IndicatorTile, PlanBlock } from '../city/CityReportView';

const html = (el: React.ReactElement) => renderToString(el).replaceAll('<!-- -->', '');
const profile = buildCityProfile(CityDataSchema.parse(izmir));
const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: 720, valid_hours: { pm2_5: 720, pm10: 720, nitrogen_dioxide: 720, ozone: 720 }, pm2_5_ugm3: 22, pm10_ugm3: 30, no2_ugm3: 25, o3_ugm3: 60 }));
const withAir = buildCityProfile({ ...(CityDataSchema.parse(izmir) as CityData), air_quality: { year: 2025, grid: { lat: 38.4, lon: 27.1 }, months } });

describe('şehir karnesi', () => {
  it('is offered on the first screen as its own section', () => {
    const page = html(<App />);
    expect(page).toContain('Şehir karnesi 2053');
    expect(page).toContain('value="city"');
  });
  it('starts with a city picker that explains the sources', () => {
    const page = html(<CityReportView />);
    expect(page).toContain('Bir şehir seçin');
    expect(page).toContain('Yükleniyor');
    expect(page).toContain('kaynağı ve yılı');
  });
  it('shows emissions by group with source and year', () => {
    const page = html(<EmissionsBlock profile={profile} />);
    expect(page).toContain('Sanayi');
    expect(page).toContain('Climate TRACE');
    expect(page).toContain('2023');
    expect(page).toContain('milyon t CO₂e');
  });
  it('grades air quality against WHO and names the source and year', () => {
    const tile = html(<IndicatorTile indicator={withAir.indicators.find((i) => i.key === 'pm2_5')!} />);
    expect(tile).toContain('DSÖ ara hedefinin de üstünde');
    expect(tile).toContain('CAMS');
    expect(tile).toContain('2025');
  });
  it('shows an unknown value as Bilinmiyor, never 0', () => {
    const p = buildCityProfile({ ...(CityDataSchema.parse(izmir) as CityData), emissions: null });
    expect(html(<IndicatorTile indicator={p.indicators.find((i) => i.key === 'emissions_total')!} />)).toContain('Bilinmiyor');
  });
  it('labels a rules plan, groups actions by period and shows what each rests on', () => {
    const plan = toCityPlan(ruleCityPlan(withAir), { source: 'rules', model: null, fallback_reason_tr: 'Yapay zekâ anahtarı tanımlı değil.' });
    const page = html(<PlanBlock plan={plan} profile={withAir} />);
    expect(page).toContain('Kurallar');
    expect(page).toContain('2026–2030');
    expect(page).toContain('Dayandığı veri');
    expect(page).toContain('IPCC');
  });
});

describe('API sunucusu kapalıyken', () => {
  it('a non-JSON 5xx from the dev proxy names the stopped API server instead of a vague error', async () => {
    const { getCities, invalidResponseMessage } = await import('../api');
    const original = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status: 500 })) as typeof fetch;
    try { await expect(getCities()).rejects.toThrow('API sunucusu (3001 portu) çalışmıyor'); }
    finally { globalThis.fetch = original; }
    expect(invalidResponseMessage(200)).toBe('Sunucudan geçerli bir yanıt alınamadı.');
  });
});
