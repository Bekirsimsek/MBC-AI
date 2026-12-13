import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Polygon } from '@urban2053/shared';
import { useSatelliteLayer } from '../map/useSatelliteLayer';
import { satelliteViewport } from './satelliteViewport';

/** The browser displays the same validated, origin-restricted Satellite tiles as the drawing map.
 * Keep those tiles out of the analysis upload and the persistent Sentinel cache. */
export function SatelliteFigure({ polygon, children }: { polygon: Polygon; children: ReactNode }) {
  const catalog = useSatelliteLayer();
  const layer = catalog?.layers.find(item => item.id === 'maptiler-satellite');
  const view = useMemo(() => layer && satelliteViewport(polygon, layer), [layer, polygon]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!view || !layer || state !== 'loading') return;
    const context = canvas.current?.getContext('2d');
    if (!context) { setState('failed'); return; }
    let remaining = view.tiles.length;
    const fail = () => setState('failed');
    const deadline = window.setTimeout(fail, 15000);
    // Compose at native pixel positions first. Scaling the tiles individually leaves seams.
    const images = view.tiles.map(tile => {
      const image = new Image();
      image.onerror = fail;
      image.onload = () => {
        if (image.naturalWidth !== layer.tileSize || image.naturalHeight !== layer.tileSize) return fail();
        context.drawImage(image, tile.x, tile.y);
        if (--remaining === 0) setState('ready');
      };
      image.src = tile.url;
      return image;
    });
    return () => {
      window.clearTimeout(deadline);
      for (const image of images) {
        image.onload = image.onerror = null;
        if (!image.complete) image.removeAttribute('src');
      }
    };
  }, [layer, view, state]);

  if (!catalog) return <>{children ?? <p role="status">Uydu katmanı hazırlanıyor…</p>}</>;
  if (!view || !layer || state === 'failed') return <>
    <p className="note" role="status">MapTiler Satellite görüntüsü alınamadı.{children && ' Sentinel-2 görüntüsü gösteriliyor.'}</p>
    {view && <button type="button" className="secondary" onClick={() => setState('loading')}>MapTiler görüntüsünü yeniden dene</button>}
    {children}
  </>;

  const ready = state === 'ready';
  return <>
    <figure className="satellite-figure satellite-preview" style={{ width: `min(100%, ${view.width}px)` }}>
      <div className="satellite-viewport">
        {!ready && <span role="status">Uydu görüntüsü yükleniyor…</span>}
        <canvas ref={canvas} width={view.width} height={view.height} role="img" aria-hidden={!ready}
          aria-label="MapTiler Satellite üzerinde seçilen alanın sarı sınırı" style={{ visibility: ready ? 'visible' : 'hidden' }} />
        {ready && <svg viewBox={`0 0 ${view.width} ${view.height}`} className="satellite-outline" aria-hidden="true">
          {view.rings.map((ring, i) => <g key={i} fill="none" strokeLinejoin="round">
            <polygon points={ring.join(' ')} stroke="#161e19" strokeOpacity=".8" strokeWidth="5" vectorEffect="non-scaling-stroke" />
            <polygon points={ring.join(' ')} stroke={i ? '#fb923c' : '#fde047'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </g>)}
        </svg>}
        {ready && <a href="https://www.maptiler.com/" target="_blank" rel="noopener noreferrer">
          <img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler logosu" width="100" height="30" />
        </a>}
      </div>
      {ready && <figcaption>
        <strong>Uydu · MapTiler Satellite</strong> — Sarı çizgi seçtiğiniz alanı gösterir. Görüntü tarihi ve ayrıntı düzeyi konuma göre değişebilir.
        {/* Only the sanitized HTML produced by layerCatalog.mapTilerLayer. */}
        <div dangerouslySetInnerHTML={{ __html: layer.attribution }} />
      </figcaption>}
    </figure>
    {ready && children && <details className="satellite-source">
      <summary>Analizde kullanılan Sentinel-2 görüntüsü</summary>
      {children}
    </details>}
  </>;
}
