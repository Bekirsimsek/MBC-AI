import { satelliteFrame, toMercator, type Polygon } from '@urban2053/shared';
import type { BaseLayer } from '../map/layerCatalog';

const HALF_WORLD = toMercator([180, 0])[0];
const TARGET_WIDTH = 1024;
const ASPECT = 4 / 3;
const MAX_TILES = 16;

/** A single north-up viewport. Only display coordinates change, never the measured polygon. */
export function satelliteViewport(polygon: Polygon, layer: BaseLayer) {
  if (layer.id !== 'maptiler-satellite') return null;
  const frame = satelliteFrame(polygon);
  if (!frame) return null;
  // Use the actual outer ring, not the Sentinel image's minimum 300 m context window.
  const xs = frame.outline[0]!.map(([x]) => x);
  const ys = frame.outline[0]!.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const bottom = Math.min(...ys), top = Math.max(...ys);
  const extent = 1.25 * Math.max(right - left, (top - bottom) * ASPECT);
  const size = layer.tileSize;
  const min = layer.minZoom + layer.zoomOffset;
  const max = layer.maxNativeZoom + layer.zoomOffset;
  const ideal = Math.ceil(Math.log2(TARGET_WIDTH * 2 * HALF_WORLD / (extent * size)));
  // At most one screenful, at a single source zoom. Choose the level before requesting any tiles.
  for (let z = Math.max(min, Math.min(ideal, max)); z >= min; z--) {
    const world = size * 2 ** z;
    const scale = world / (2 * HALF_WORLD);
    const width = Math.min(world, Math.max(Math.ceil(extent * scale), z === max ? 512 : 0));
    const height = Math.ceil(width / ASPECT);
    const x0 = Math.max(0, Math.min(world - width, Math.round((HALF_WORLD + (left + right) / 2) * scale - width / 2)));
    const y0 = Math.max(0, Math.min(world - height, Math.round((HALF_WORLD - (top + bottom) / 2) * scale - height / 2)));
    const firstX = Math.floor(x0 / size), lastX = Math.ceil((x0 + width) / size);
    const firstY = Math.floor(y0 / size), lastY = Math.ceil((y0 + height) / size);
    if ((lastX - firstX) * (lastY - firstY) > MAX_TILES) continue;
    const tiles = [];
    for (let y = firstY; y < lastY; y++) {
      for (let x = firstX; x < lastX; x++) {
        const url = layer.tileUrl.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
        tiles.push({ url, x: x * size - x0, y: y * size - y0 });
      }
    }
    const rings = frame.outline.map(ring => ring.map(([x, y]) =>
      [Math.round((HALF_WORLD + x) * scale - x0), Math.round((HALF_WORLD - y) * scale - y0)]));
    return { width, height, tiles, rings };
  }
  return null;
}
