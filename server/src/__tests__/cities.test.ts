import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CityPlanSchema, ruleCityPlan, type CityProfile } from '@urban2053/shared';
import { createApp } from '../app.js';
import { createCitySource } from '../services/cityData.js';
import { createCityPlanWriter, rulesCityPlanWriter, validatedCityPlanWriter } from '../services/ai/cityPlan.js';

const cities = createCitySource();

describe('cached city data', () => {
  it('every committed city file validates and builds a profile with sourced emissions', async () => {
    const list = await cities.list();
    expect(list.length).toBeGreaterThanOrEqual(8);
    for (const { id } of list) {
      const p = (await cities.profile(id))!;
      const total = p.indicators.find((i) => i.key === 'emissions_total')!;
      expect(total.value).not.toBeNull();
      expect(total.source).toBe('climate_trace');
      expect(p.sources.some((s) => s.id === 'climate_trace')).toBe(true);
      for (const i of p.indicators) expect(i.period).toBeTruthy();
    }
  });
  it('rejects unknown or unsafe ids', async () => {
    expect(await cities.profile('../package')).toBeNull();
    expect(await cities.profile('atlantis')).toBeNull();
  });
});

describe('city plan writer', () => {
  let profile: CityProfile;
  beforeAll(async () => { profile = (await cities.profile('istanbul'))!; });
  const answer = () => ({ situation: 'Ulaşım ve binalar en büyük kaynaklar.', actions: ruleCityPlan(profile).actions.map((a) => ({ ...a, rationale: 'Ölçülen soruna yanıt verir.' })) });

  it('accepts a valid model answer and labels it ai', async () => {
    const plan = await validatedCityPlanWriter('gemini', 'g', async () => answer()).write(profile);
    expect(plan.source).toBe('ai');
    expect(CityPlanSchema.parse(plan).actions[0]!.sources.length).toBeGreaterThan(0);
  });
  it('retries once with reasons, then falls back to labelled rules', async () => {
    const generate = vi.fn(async () => ({ ...answer(), situation: 'Emisyon 2023 yılında arttı.' }));
    const plan = await validatedCityPlanWriter('gemini', 'g', generate).write(profile);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(plan.source).toBe('rules');
    expect(plan.fallback_reason_tr).toContain('sabit kurallarla');
  });
  it('rejects an action outside the closed list', async () => {
    const plan = await validatedCityPlanWriter('gemini', 'g', async () => ({ ...answer(), actions: [{ action_id: 'new_highway', phase: 'short', rationale: 'x', basis: ['emissions_total'] }, ...answer().actions] })).write(profile);
    expect(plan.source).toBe('rules');
  });
  it('mock provider returns labelled test text; no key means rules', async () => {
    const mock = await createCityPlanWriter({ AI_PROVIDER: 'mock' }).write(profile);
    expect(mock.source).toBe('mock');
    expect(mock.situation_tr).toContain('Deneme metni');
    expect((await createCityPlanWriter({ AI_PROVIDER: 'gemini' }).write(profile)).source).toBe('rules');
  });
});

describe('city routes', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base = '';
  const write = vi.fn(rulesCityPlanWriter().write);
  beforeAll(async () => {
    server = createApp({ env: {}, cityPlan: { name: 'off', write } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/cities';
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))));

  it('lists cities, serves a profile and a plan, and 404s unknown cities', async () => {
    const list = await (await fetch(base)).json() as { id: string; name_tr: string }[];
    expect(list.map((c) => c.name_tr)).toContain('İstanbul');
    expect(list).toContainEqual(expect.objectContaining({ id: 'karabuk', name_tr: 'Karabük' }));
    for (const id of ['istanbul', 'karabuk']) {
      const city = await (await fetch(base + '/' + id)).json() as CityProfile;
      expect(city.id).toBe(id);
      for (const key of ['warming', 'projected_warming', 'pm2_5', 'emissions_total']) {
        expect(city.indicators.find(i => i.key === key)?.value).toEqual(expect.any(Number));
      }
    }
    const profile = await (await fetch(base + '/ankara')).json() as CityProfile;
    expect(profile.name_tr).toBe('Ankara');
    const res = await fetch(base + '/ankara/plan', { method: 'POST' });
    expect(CityPlanSchema.parse(await res.json()).source).toBe('rules');
    expect((await fetch(base + '/atlantis')).status).toBe(404);
    expect((await fetch(base + '/atlantis/plan', { method: 'POST' })).status).toBe(404);
  });
});

it('reuses a plan only while the same-day profile is unchanged', async () => {
  const profile = (await cities.profile('istanbul'))!;
  const mock = createCityPlanWriter({ AI_PROVIDER: 'mock' });
  const write = vi.fn(mock.write);
  const server = createApp({ env: {}, cities: { list: cities.list, profile: async () => profile },
    cityPlan: { name: 'mock', write } }).listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/cities/istanbul/plan';
    const request = async () => CityPlanSchema.parse(await (await fetch(url, { method: 'POST' })).json());
    expect((await request()).source).toBe('mock');
    await request();
    expect(write).toHaveBeenCalledTimes(1);
    profile.indicators = profile.indicators.filter(i => i.source !== 'cmip6');
    await request();
    expect(write).toHaveBeenCalledTimes(2);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
