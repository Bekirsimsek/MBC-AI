import type { HealthResponse, MapTilerSource } from '../api';
import { getSatelliteLayerConfig } from '../api';
import { SATELLITE_TILE_URL, SATELLITE_ATTRIBUTION_TR, SATELLITE_MAX_NATIVE_ZOOM } from '@urban2053/shared';

/** Tile layer settings shared by every map (kept free of Leaflet so tests can import them). */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
/** tile.openstreetmap.org serves zoom 0–19; the map lets the user go no further, so tiles are never blown up. */
export const OSM_MAX_ZOOM = 19;
/** OSM drawn over the satellite image in the hybrid layer: roads, buildings and names stay readable on the photo. */
export const HYBRID_OSM_OPACITY = 0.45;

// P2 supplies public raster templates and source credits from TileJSON, never raw HTML.
function raster(source: MapTilerSource | undefined, hybrid: boolean) {
  if (!source || typeof source.attribution !== 'string' || !source.attribution.trim()
    || ![256, 512].includes(source.tile_size) || !Number.isInteger(source.maxzoom)
    || source.maxzoom < 1 || source.maxzoom > 30) return null;
  const path = 'https://api.maptiler.com/' + (hybrid ? 'maps/hybrid-v4/' : 'tiles/satellite-v2/');
  const url = source.tile_url;
  if (typeof url !== 'string' || !url.startsWith(path)
    || !/^(?:256\/|512\/)?\{z\}\/\{x\}\/\{y\}\.(jpg|png|webp)\?key=[\w-]+$/.test(url.slice(path.length))) return null;
  const sizePrefix = url.slice(path.length).split('/')[0];
  if (sizePrefix !== '{z}' && (!hybrid || sizePrefix !== String(source.tile_size))) return null;
  const offset = source.tile_size === 512 ? 1 : 0;
  return {
    url, tileSize: source.tile_size, zoomOffset: offset ? -1 : 0, minZoom: offset,
    maxNativeZoom: source.maxzoom + offset,
    attribution: '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">© MapTiler</a> '
      + source.attribution.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  };
}

export function mapSources(health: HealthResponse) {
  const satellite = raster(health.maptiler?.satellite, false);
  const hybrid = raster(health.maptiler?.hybrid, true);
  const sentinel = getSatelliteLayerConfig(health) ?? (health.satellite_configured || satellite || hybrid
    ? { tileUrl: SATELLITE_TILE_URL, attribution: SATELLITE_ATTRIBUTION_TR, maxNativeZoom: SATELLITE_MAX_NATIVE_ZOOM }
    : null);
  return { satellite, hybrid, sentinel };
}
