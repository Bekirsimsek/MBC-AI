/** Tile layer settings shared by every map (kept free of Leaflet so tests can import them). */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
/** tile.openstreetmap.org serves zoom 0–19; the map lets the user go no further, so tiles are never blown up. */
export const OSM_MAX_ZOOM = 19;
/** OSM drawn over the satellite image in the hybrid layer: roads, buildings and names stay readable on the photo. */
export const HYBRID_OSM_OPACITY = 0.45;
