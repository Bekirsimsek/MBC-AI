/** Tile layer settings shared by every map (kept free of Leaflet so tests can import them). */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
/** tile.openstreetmap.org serves zoom 0–19; the map lets the user go no further, so tiles are never blown up. */
export const OSM_MAX_ZOOM = 19;
/** OSM drawn over the satellite image in the hybrid layer: roads, buildings and names stay readable on the photo. */
export const HYBRID_OSM_OPACITY = 0.45;
export const SATELLITE_NAME = 'Uydu (Sentinel-2, 10 m)';
export const SATELLITE_HYBRID_NAME = 'Uydu + harita (hibrit, 10 m)';
/** Sentinel-2 pixels are 10 m; past about zoom 15 (or the source's own highest zoom) the image is enlarged and blurry. */
export const SATELLITE_SHARP_ZOOM = 15;

/** The note shown on the map when a satellite layer is enlarged past its real detail, or null. */
export function satelliteZoomNote(layerName: string, zoom: number, maxNativeZoom: number | undefined): string | null {
  if (layerName !== SATELLITE_NAME && layerName !== SATELLITE_HYBRID_NAME) return null;
  if (zoom <= (maxNativeZoom ?? SATELLITE_SHARP_ZOOM)) return null;
  return 'Uydu görüntüsü 10 m çözünürlüklüdür; bu yakınlıkta bulanık görünür. Sokak ayrıntısı için "Harita" katmanını kullanın.';
}
