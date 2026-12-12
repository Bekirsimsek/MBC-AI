import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnalysis, geocode, getAnalysis, getHealth, getSatelliteLayerConfig, requestClimate, saveGeometry, saveScenarios, updateObservations, uploadPhoto } from '../api';

afterEach(() => vi.restoreAllMocks());

describe('client API', () => {
  it('reads satellite configuration from health', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        ok: true,
        satellite_configured: true,
        satellite_tile_url: 'https://tiles.example/{z}/{x}/{y}.png',
        satellite_attribution: '© Example',
      }), { status: 200 }),
    ));

    await expect(getHealth()).resolves.toMatchObject({ satellite_configured: true });
  });

  it('encodes the geocode query and returns results', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ label: 'İstanbul', lat: 41, lon: 29 }]), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(geocode('Kadıköy İstanbul')).resolves.toEqual([{ label: 'İstanbul', lat: 41, lon: 29 }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/geocode?q=Kad%C4%B1k%C3%B6y%20%C4%B0stanbul');
  });

  it('surfaces the Turkish API error message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message_tr: 'Konum bulunamadı.' } }), { status: 404 }),
    ));

    await expect(geocode('yok')).rejects.toThrow('Konum bulunamadı.');
  });

  it('shows a Turkish message when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(getHealth()).rejects.toThrow('Sunucuya ulaşılamadı.');
  });

  it('does not expose the satellite layer without a URL', () => {
    expect(getSatelliteLayerConfig({ ok: true, satellite_configured: false })).toBeNull();
    expect(getSatelliteLayerConfig({ ok: true, satellite_configured: true })).toBeNull();
  });
});

describe('saveGeometry', () => {
  const update = {
    geometry: { site: { type: 'Polygon' as const, coordinates: [[[29, 41], [29.001, 41], [29.001, 41.001], [29, 41]]] as [number, number][][] }, sections: [], protected: [], excluded_intervals: [] },
    params: { pedestrian_clear_m: 1.8, buffer_m: 0.2, end_clearance_m: 1, allow_vehicle_conversion: false, irrigation: 'unknown' as const, light: 'unknown' as const, land_use: null, tree_kind: null, farming: null, street_use: 'residential' as const },
    field_measurements: [],
  };
  afterEach(() => vi.unstubAllGlobals());

  it('sends PUT /api/analyses/:id/geometry and returns measurements', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ measurements: [], warnings: ['uyarı'] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(saveGeometry('a 1', update)).resolves.toEqual({ measurements: [], warnings: ['uyarı'] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/analyses/a%201/geometry');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual(update);
  });

  it('shows the Turkish 422 message from the server', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: { code: 'INVALID_GEOMETRY', message_tr: 'Saha sınırı kendini kesiyor.' } }), { status: 422 })));
    await expect(saveGeometry('x', update)).rejects.toThrow('Saha sınırı kendini kesiyor.');
  });

  it('shows a Turkish message when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(saveGeometry('x', update)).rejects.toThrow('Sunucuya ulaşılamadı.');
  });
});

describe('wizard API calls', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = (body: unknown, status = 200) => vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), { status }));

  it('creates an analysis with POST /api/analyses', async () => {
    const fetchMock = ok({ id: 'a1' }, 201);
    vi.stubGlobal('fetch', fetchMock);
    const input = { location: { lat: 41, lon: 29, label: null }, mode: 'corridor' as const, goal: 'balanced' as const };
    await expect(createAnalysis(input)).resolves.toEqual({ id: 'a1' });
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/analyses');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: JSON.stringify(input) });
  });

  it('reads an analysis and starts climate with POST /climate', async () => {
    const fetchMock = ok(null);
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestClimate('a 1')).resolves.toBeNull();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/analyses/a%201/climate');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST' });
    vi.stubGlobal('fetch', ok({ id: 'a1' }));
    await expect(getAnalysis('a1')).resolves.toEqual({ id: 'a1' });
  });

  it('uploads the photo as multipart and passes an AI failure through as data, not as success', async () => {
    const failed = { status: 'failed', model: 'gemini', error: { code: 'AI_ANALYSIS_FAILED', message_tr: 'Görsel analiz yapılamadı.' } };
    const fetchMock = ok(failed);
    vi.stubGlobal('fetch', fetchMock);
    await expect(uploadPhoto('a1', new Blob(['x'], { type: 'image/jpeg' }))).resolves.toEqual(failed);
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe('POST');
    expect((init.body as FormData).get('photo')).toBeInstanceOf(Blob);
  });

  it('shows the Turkish upload error', async () => {
    vi.stubGlobal('fetch', ok({ error: { code: 'INVALID_PHOTO_TYPE', message_tr: 'Geçerli JPEG veya PNG fotoğrafı yükleyin.' } }, 415));
    await expect(uploadPhoto('a1', new Blob(['x']))).rejects.toThrow('Geçerli JPEG veya PNG');
  });

  it('sends corrections with PATCH and scenarios with POST', async () => {
    const fetchMock = ok({ plant_candidates: [], scenarios: [] });
    vi.stubGlobal('fetch', fetchMock);
    await updateObservations('a1', { area_type: 'street' });
    expect(fetchMock.mock.calls[0]).toEqual(['/api/analyses/a1/observations', expect.objectContaining({ method: 'PATCH', body: '{"area_type":"street"}' })]);
    const params = { pedestrian_clear_m: 1.8, buffer_m: 0.2, end_clearance_m: 1, allow_vehicle_conversion: false, irrigation: 'unknown' as const, light: 'unknown' as const, land_use: null, tree_kind: null, farming: null, street_use: 'residential' as const };
    await saveScenarios('a1', 'social', params);
    expect(fetchMock.mock.calls[1]).toEqual(['/api/analyses/a1/scenarios', expect.objectContaining({ method: 'POST', body: JSON.stringify({ goal: 'social', params }) })]);
  });
});
