import { useEffect, useRef, useState } from 'react';
import { DomEvent } from 'leaflet';
import { LayerGroup, LayersControl, TileLayer, useMapEvents } from 'react-leaflet';
import { displayTileUrl, createTileLoadCycle, fallbackBaseLayer, OSM_ATTRIBUTION, OSM_LAYER, recordTileResult, shouldFallback, type BaseLayer, type TileLoadCycle } from './layerCatalog';
import { HYBRID_OSM_OPACITY, satelliteZoomNote } from './mapLayers';
import { useSatelliteLayer } from './useSatelliteLayer';
import './baseLayers.css';

/** A batch is complete only when all its tiles have either loaded or failed. */
function MonitoredTiles({ layer, owner, overlay = false, onComplete }: {
  layer: BaseLayer; owner: BaseLayer['id']; overlay?: boolean;
  onComplete: (id: BaseLayer['id'], cycle: TileLoadCycle, overlay: boolean) => void;
}) {
  const cycle = useRef(createTileLoadCycle());
  const [standard, setStandard] = useState(false);
  const url = standard ? layer.tileUrl : displayTileUrl(layer, globalThis.devicePixelRatio ?? 1);
  return <TileLayer key={standard ? 'standard' : 'preferred'} url={url} attribution={layer.attribution} tileSize={layer.tileSize}
    zoomOffset={layer.zoomOffset} minZoom={layer.minZoom} maxNativeZoom={layer.maxNativeZoom} maxZoom={layer.maxZoom}
    opacity={overlay ? HYBRID_OSM_OPACITY : 1}
    detectRetina={false} updateWhenIdle updateWhenZooming={false} keepBuffer={0}
    eventHandlers={{
      loading: () => { cycle.current = createTileLoadCycle(); },
      tileload: (event) => recordTileResult(cycle.current, event.tile, true),
      tileerror: (event) => recordTileResult(cycle.current, event.tile, false),
      load: () => {
        const { loaded, failed } = cycle.current;
        if (url !== layer.tileUrl && !loaded.size && failed.size) {
          setStandard(true);
          return;
        }
        onComplete(owner, cycle.current, overlay);
      },
    }} />;
}

function ReadyLayers({ initial }: { initial: { layers: BaseLayer[]; warning: string | null } }) {
  const layers = initial.layers;
  const [selected, setSelected] = useState(layers[0]?.id);
  const selectedRef = useRef(selected);
  const [tileWarning, setTileWarning] = useState<string | null>(null);
  const [retryTarget, setRetryTarget] = useState<BaseLayer['id'] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const failedAttempts = useRef(new Set<BaseLayer['id']>());
  const [zoom, setZoom] = useState<number | null>(null);
  const information = useRef<HTMLDivElement>(null);
  const map = useMapEvents({
    baselayerchange: (event) => {
      const layer = layers.find((candidate) => candidate.name === event.name);
      if (layer) { selectedRef.current = layer.id; setSelected(layer.id); }
    },
    zoomend: () => setZoom(map.getZoom()),
  });
  const active = layers.find((layer) => layer.id === selected);
  const maptiler = active?.id.startsWith('maptiler');
  const blurryNote = active ? satelliteZoomNote(active.name, zoom ?? map.getZoom(), active.maxNativeZoom) : null;

  useEffect(() => {
    if (active) map.setMaxZoom(active.maxZoom);
  }, [map, active]);
  useEffect(() => {
    if (active) return;
    map.attributionControl.addAttribution(OSM_ATTRIBUTION);
    return () => { map.attributionControl.removeAttribution(OSM_ATTRIBUTION); };
  }, [map, active]);
  useEffect(() => {
    if (information.current) {
      DomEvent.disableClickPropagation(information.current);
      DomEvent.disableScrollPropagation(information.current);
    }
  }, []);

  const completeCycle = (id: BaseLayer['id'], cycle: TileLoadCycle, overlay: boolean) => {
    if (selectedRef.current !== id) return;
    if (cycle.failed.size === 0) {
      if (retryTarget === id) { setTileWarning(null); setRetryTarget(null); }
      return;
    }
    setRetryTarget(id);
    if (!shouldFallback(cycle)) {
      setTileWarning('Bazı harita karoları yüklenemedi; katman korunuyor. İsterseniz yeniden deneyebilirsiniz.');
      return;
    }
    // A failed OSM overlay must not discard a working Sentinel-2 image.
    if (!overlay) failedAttempts.current.add(id);
    const fallback = overlay ? layers.find((layer) => layer.id === 'sentinel') ?? null
      : fallbackBaseLayer(layers, failedAttempts.current);
    if (fallback) { selectedRef.current = fallback.id; setSelected(fallback.id); }
    setTileWarning(fallback
      ? `Bu görünümün karoları yüklenemedi (erişim, kota veya ağ hatası). ${fallback.name} katmanına geçildi. Önceki katmanı yeniden deneyebilirsiniz.`
      : 'Bu görünümün karoları yüklenemedi. Konum ve çizimler korunuyor; yeniden deneyebilir veya başka katman seçebilirsiniz.');
  };

  const retry = () => {
    if (!retryTarget) return;
    failedAttempts.current.clear();
    selectedRef.current = retryTarget;
    setSelected(retryTarget);
    setAttempt((value) => value + 1);
    setTileWarning(null);
    setRetryTarget(null);
  };

  return <>
    <LayersControl position="topright">
      {layers.map((layer) => <LayersControl.BaseLayer key={layer.id} checked={selected === layer.id} name={layer.name}>
        <LayerGroup key={`${layer.id}-${attempt}`}>
          <MonitoredTiles layer={layer} owner={layer.id} onComplete={completeCycle} />
          {layer.osmOverlay && <MonitoredTiles layer={OSM_LAYER} owner={layer.id} overlay onComplete={completeCycle} />}
        </LayerGroup>
      </LayersControl.BaseLayer>)}
    </LayersControl>
    <div ref={information} className="leaflet-bottom leaflet-left map-layer-information">
      {maptiler && <a className="leaflet-control maptiler-logo" href="https://www.maptiler.com/" target="_blank" rel="noopener noreferrer">
        <img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler logosu" width="100" height="30" />
      </a>}
      <div className="leaflet-control map-layer-note" role="status" aria-live="polite">
        {initial.warning && <span>{initial.warning}</span>}
        {tileWarning && <span>{tileWarning}</span>}
        {active && <span>{active.name}</span>}
        {blurryNote && <span>{blurryNote}</span>}
        {active && active.id !== 'osm' && <span>Görüntü tarihi ve yerel ayrıntı düzeyi değişebilir; sınır kadastro parseli değildir.</span>}
        {active && (zoom ?? map.getZoom()) > active.maxNativeZoom && <span>Dijital yakınlaştırma; ek görüntü ayrıntısı sağlamaz.</span>}
      </div>
      {retryTarget && <button className="leaflet-control map-layer-retry" type="button" onClick={retry}>Katmanı yeniden dene</button>}
    </div>
  </>;
}

export function BaseLayers({ mapName = 'Harita' }: { mapName?: string }) {
  const catalog = useSatelliteLayer();
  const initial = catalog && { ...catalog, layers: catalog.layers.map((layer) => layer.id === 'osm' ? { ...layer, name: mapName } : layer) };
  return initial ? <ReadyLayers initial={initial} /> : <div className="leaflet-bottom leaflet-left">
    <div className="leaflet-control map-layer-note" role="status">Harita katmanları yükleniyor…</div>
  </div>;
}
