import { getHealth, getMapTilerTileJson, getSatelliteLayerConfig, type HealthResponse } from '../api';

export const OSM_ATTRIBUTION = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';
export const MAPTILER_ATTRIBUTION = '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">© MapTiler</a>';
export type BaseLayer = {
  id: 'osm' | 'sentinel' | 'maptiler-satellite' | 'maptiler-hybrid';
  name: string;
  tileUrl: string;
  attribution: string;
  tileSize: number;
  zoomOffset: number;
  minZoom: number;
  maxNativeZoom: number;
  maxZoom: number;
};
export const OSM_LAYER: BaseLayer = {
  id: 'osm', name: 'OpenStreetMap', tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: OSM_ATTRIBUTION, tileSize: 256, zoomOffset: 0, minZoom: 0, maxNativeZoom: 19, maxZoom: 22,
};

/** TileJSON is authoritative for URLs, attribution and source zooms. No API key is constructed here. */
export function mapTilerLayer(metadata: unknown, kind: 'satellite' | 'hybrid', tileSize: 256 | 512): BaseLayer | null {
  if (!metadata || typeof metadata !== 'object' || (tileSize !== 256 && tileSize !== 512)) return null;
  const data = metadata as Record<string, unknown>;
  if ((data.tileSize !== undefined && data.tileSize !== tileSize) ||
      (data.tilesize !== undefined && data.tilesize !== tileSize)) return null;
  if (!Array.isArray(data.tiles) || typeof data.tiles[0] !== 'string' ||
      typeof data.attribution !== 'string' || !data.attribution.trim() ||
      typeof data.maxzoom !== 'number' || !Number.isInteger(data.maxzoom) || data.maxzoom < 0 || data.maxzoom > 24 ||
      (data.scheme !== undefined && data.scheme !== 'xyz')) return null;
  const minzoom = data.minzoom ?? 0;
  if (typeof minzoom !== 'number' || !Number.isInteger(minzoom) || minzoom < 0 || minzoom > data.maxzoom) return null;
  const tileUrl = data.tiles[0];
  let url: URL;
  try { url = new URL(tileUrl); } catch { return null; }
  if (kind === 'hybrid' ? !url.pathname.startsWith('/maps/hybrid') : !url.pathname.startsWith('/tiles/satellite-v')) return null;
  if (url.origin !== 'https://api.maptiler.com' || url.username || url.password ||
      !/^\/(tiles\/satellite-v\d+|maps\/hybrid(?:-v\d+)?)\//.test(url.pathname) ||
      !/\.(jpg|jpeg|png|webp)$/.test(url.pathname) ||
      !['{z}', '{x}', '{y}'].every((token) => tileUrl.includes(token))) return null;
  // 512 px tiles cover the same extent as four 256 px tiles. Leaflet zoom is one above source zoom.
  const zoomOffset = tileSize === 512 ? -1 : 0;
  const maxNativeZoom = data.maxzoom - zoomOffset;
  return {
    id: `maptiler-${kind}`, name: kind === 'satellite' ? 'MapTiler Satellite (yüksek ayrıntı)' : 'MapTiler Hybrid (uydu + etiketler)',
    tileUrl, attribution: `${data.attribution} | ${MAPTILER_ATTRIBUTION} | ${OSM_ATTRIBUTION}`,
    tileSize, zoomOffset, minZoom: minzoom - zoomOffset, maxNativeZoom, maxZoom: Math.max(22, maxNativeZoom),
  };
}

export async function loadBaseLayers(health: HealthResponse): Promise<{ layers: BaseLayer[]; warning: string | null }> {
  const layers: BaseLayer[] = [];
  const satellite = getSatelliteLayerConfig(health);
  if (satellite) layers.push({
    id: 'sentinel', name: 'Uydu (Sentinel-2, 10 m)', ...satellite,
    attribution: `${satellite.attribution} | ${OSM_ATTRIBUTION}`, tileSize: 256, zoomOffset: 0,
    minZoom: 0, maxNativeZoom: satellite.maxNativeZoom ?? 14, maxZoom: 22,
  });
  // Only two small metadata requests, once per page session. Inactive layers never request tiles.
  const results = await Promise.all((['satellite', 'hybrid'] as const).map(async (kind) => {
    const config = health.maptiler?.[kind];
    if (!config) return undefined;
    try {
      return mapTilerLayer(await getMapTilerTileJson(config.tilejson_url), kind, config.tile_size);
    } catch { return null; }
  }));
  for (const layer of results) if (layer) layers.push(layer);
  return {
    layers: [...layers.filter((layer) => layer.id.startsWith('maptiler')), OSM_LAYER, ...layers.filter((layer) => layer.id === 'sentinel')],
    warning: results.includes(null) ? 'MapTiler katmanlarından biri kullanılamıyor; kullanılabilir haritalarla devam edebilirsiniz.' : null,
  };
}

let catalog: ReturnType<typeof loadBaseLayers> | undefined;
/** Shared by location, drawing and scan maps, including React StrictMode mounts. */
export function getBaseLayers() {
  catalog ??= getHealth(AbortSignal.timeout(5000)).then(loadBaseLayers).catch(() => ({
    layers: [OSM_LAYER], warning: 'Harita yapılandırması alınamadı; OpenStreetMap ile devam edebilirsiniz.',
  }));
  return catalog;
}

const failed = new Set<BaseLayer['id']>();
export function availableBaseLayers(layers: BaseLayer[]) {
  return layers.filter((layer) => !failed.has(layer.id));
}

/** A quota/auth failure also disables the other MapTiler style for this page session. */
export function failBaseLayer(layers: BaseLayer[], id: BaseLayer['id']) {
  if (id.startsWith('maptiler')) {
    failed.add('maptiler-satellite');
    failed.add('maptiler-hybrid');
  } else failed.add(id);
  const available = availableBaseLayers(layers);
  return { layers: available, fallback: available.find((layer) => layer.id === 'sentinel') ?? available.find((layer) => layer.id === 'osm') ?? available[0] ?? null };
}
