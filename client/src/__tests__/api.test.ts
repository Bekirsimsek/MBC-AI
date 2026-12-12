import { afterEach, describe, expect, it, vi } from 'vitest';
import { geocode, getHealth, getSatelliteLayerConfig, saveGeometry } from '../api';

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
    params: { pedestrian_clear_m: 1.8, buffer_m: 0.2, end_clearance_m: 1, allow_vehicle_conversion: false, irrigation: 'unknown' as const, light: 'unknown' as const },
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
