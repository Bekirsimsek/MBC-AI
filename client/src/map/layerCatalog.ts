import { getHealth, getMapTilerTileJson, getSatelliteLayerConfig, type HealthResponse } from '../api';
import { OSM_MAX_ZOOM, OSM_TILE_URL, SATELLITE_HYBRID_NAME, SATELLITE_NAME } from './mapLayers';

export const OSM_ATTRIBUTION = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';
export const MAPTILER_ATTRIBUTION = '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">© MapTiler</a>';
export type BaseLayer = {
  id: 'osm' | 'sentinel' | 'sentinel-hybrid' | 'maptiler-satellite' | 'maptiler-hybrid';
  name: string;
  tileUrl: string;
  attribution: string;
  tileSize: number;
  zoomOffset: number;
  minZoom: number;
  maxNativeZoom: number;
  maxZoom: number;
  osmOverlay?: boolean;
};
export const OSM_LAYER: BaseLayer = {
  id: 'osm', name: 'Harita', tileUrl: OSM_TILE_URL,
  attribution: OSM_ATTRIBUTION, tileSize: 256, zoomOffset: 0, minZoom: 0, maxNativeZoom: OSM_MAX_ZOOM, maxZoom: OSM_MAX_ZOOM,
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®' };
/** TileJSON credits are HTML: turn entities such as &copy; into characters before escaping, so they are not shown literally. */
const decodeEntities = (text: string) => text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name: string) => {
  if (name[0] === '#') {
    const code = name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
  }
  return ENTITIES[name.toLowerCase()] ?? whole;
});
const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/**
 * Leaflet renders attribution as HTML. Keep only plain https links from TileJSON (MapTiler credits its data sources with
 * them) and escape everything else, so a changed or tampered metadata file cannot inject markup (idea from PR 28).
 */
export function safeAttribution(html: string): string {
  const out: string[] = [];
  const link = /<a\s+[^>]*?href="(https:\/\/[^"<>\s]+)"[^>]*>([^<]*)<\/a>/gi;
  let last = 0;
  for (const m of html.matchAll(link)) {
    out.push(escapeHtml(decodeEntities(html.slice(last, m.index).replace(/<[^>]*>/g, ''))));
    out.push(`<a href="${escapeHtml(decodeEntities(m[1]!))}" target="_blank" rel="noopener noreferrer">${escapeHtml(decodeEntities(m[2]!))}</a>`);
    last = m.index! + m[0].length;
  }
  out.push(escapeHtml(decodeEntities(html.slice(last).replace(/<[^>]*>/g, ''))));
  return out.join('').trim();
}

/** Adds the MapTiler and OSM credits only when the TileJSON text does not already link them. */
function withCredits(credit: string): string {
  const parts = [credit];
  if (!credit.includes('maptiler.com/copyright')) parts.push(MAPTILER_ATTRIBUTION);
  if (!credit.includes('openstreetmap.org/copyright')) parts.push(OSM_ATTRIBUTION);
  return parts.filter(Boolean).join(' | ');
}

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
  if (url.origin !== 'https://api.maptiler.com' || url.username || url.password ||
      !tileUrl.startsWith(url.origin + '/')) return null;
  // URL.pathname encodes braces. Match the literal Leaflet template without query parameters or fragments.
  const path = tileUrl.slice(url.origin.length).split(/[?#]/, 1)[0]!;
  const template = kind === 'satellite'
    ? /^\/tiles\/satellite-v\d+\/\{z\}\/\{x\}\/\{y\}(?:\.(?:jpg|jpeg|png|webp))?$/
    : /^\/maps\/hybrid(?:-v\d+)?\/(?:256\/|512\/)?\{z\}\/\{x\}\/\{y\}(?:@2x)?\.(?:jpg|jpeg|png|webp)$/;
  if (!template.test(path)) return null;
  // 512 px tiles cover the same extent as four 256 px tiles. Leaflet zoom is one above source zoom.
  const zoomOffset = tileSize === 512 ? -1 : 0;
  const maxNativeZoom = data.maxzoom - zoomOffset;
  return {
    id: `maptiler-${kind}`, name: kind === 'satellite' ? 'MapTiler Satellite (yüksek ayrıntı)' : 'MapTiler Hybrid (uydu + etiketler)',
    tileUrl, attribution: withCredits(safeAttribution(data.attribution)),
    tileSize, zoomOffset, minZoom: minzoom - zoomOffset, maxNativeZoom, maxZoom: Math.max(22, maxNativeZoom),
  };
}

// Rendered Maps API supports double-density raster images without splitting the viewport into more tiles.
export function displayTileUrl(layer: BaseLayer, pixelRatio: number) {
  if (layer.id !== 'maptiler-hybrid' || pixelRatio <= 1) return layer.tileUrl;
  return layer.tileUrl.replace(/\{y\}(?=\.(?:png|jpg|jpeg|webp)(?:\?|$))/, '{y}@2x');
}

export async function loadBaseLayers(health: HealthResponse): Promise<{ layers: BaseLayer[]; warning: string | null }> {
  const layers: BaseLayer[] = [];
  const satellite = getSatelliteLayerConfig(health);
  if (satellite) {
    const sentinel: BaseLayer = {
      id: 'sentinel', name: SATELLITE_NAME, ...satellite,
      attribution: `${satellite.attribution} | ${OSM_ATTRIBUTION}`, tileSize: 256, zoomOffset: 0,
      minZoom: 0, maxNativeZoom: satellite.maxNativeZoom ?? 14, maxZoom: OSM_MAX_ZOOM,
    };
    layers.push(sentinel, { ...sentinel, id: 'sentinel-hybrid', name: SATELLITE_HYBRID_NAME, osmOverlay: true });
  }
  // Only two small metadata requests, once per page session. Inactive layers never request tiles.
  const results = await Promise.all((['hybrid', 'satellite'] as const).map(async (kind) => {
    const config = health.maptiler?.[kind];
    if (!config) return undefined;
    try {
      return mapTilerLayer(await getMapTilerTileJson(config.tilejson_url), kind, config.tile_size);
    } catch { return null; }
  }));
  for (const layer of results) if (layer) layers.push(layer);
  return {
    layers: [...layers.filter((layer) => layer.id.startsWith('maptiler')), OSM_LAYER, ...layers.filter((layer) => layer.id.startsWith('sentinel'))],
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

export type TileLoadCycle = { loaded: Set<unknown>; failed: Set<unknown> };

export function createTileLoadCycle(): TileLoadCycle {
  return { loaded: new Set(), failed: new Set() };
}

/** Count distinct tiles; a late successful retry removes the earlier failure. */
export function recordTileResult(cycle: TileLoadCycle, tile: unknown, loaded: boolean) {
  (loaded ? cycle.failed : cycle.loaded).delete(tile);
  (loaded ? cycle.loaded : cycle.failed).add(tile);
}

/** Evaluate only at Leaflet's completed `load` event, never at the first tileerror. */
export function shouldFallback(cycle: TileLoadCycle) {
  return cycle.failed.size >= 3 && cycle.loaded.size === 0;
}

/** Skip failed providers only for automatic fallback; never remove layers or persist a session ban. */
export function fallbackBaseLayer(layers: BaseLayer[], failed: ReadonlySet<BaseLayer['id']>) {
  if (failed.has('maptiler-hybrid') && !failed.has('maptiler-satellite')) {
    const satellite = layers.find((layer) => layer.id === 'maptiler-satellite');
    if (satellite) return satellite;
  }
  const maptilerFailed = [...failed].some((id) => id.startsWith('maptiler'));
  const sentinelFailed = [...failed].some((id) => id.startsWith('sentinel'));
  const available = layers.filter((layer) => !failed.has(layer.id) &&
    !(maptilerFailed && layer.id.startsWith('maptiler')) && !(sentinelFailed && layer.id.startsWith('sentinel')));
  return available.find((layer) => layer.id === 'sentinel') ?? available.find((layer) => layer.id === 'osm') ?? available[0] ?? null;
}
