import { useEffect, useRef, useState } from 'react';
import { DomEvent } from 'leaflet';
import { LayersControl, TileLayer, useMapEvents } from 'react-leaflet';
import { failBaseLayer, OSM_ATTRIBUTION, type BaseLayer } from './baseLayers';
import { useSatelliteLayer } from './useSatelliteLayer';
import './baseLayers.css';

function ReadyLayers({ initial }: { initial: { layers: BaseLayer[]; warning: string | null } }) {
  const [layers, setLayers] = useState(initial.layers);
  const [selected, setSelected] = useState(initial.layers[0]?.id);
  const [warning, setWarning] = useState(initial.warning);
  const [zoom, setZoom] = useState<number | null>(null);
  const information = useRef<HTMLDivElement>(null);
  const map = useMapEvents({
    baselayerchange: (event) => {
      const layer = layers.find((candidate) => candidate.name === event.name);
      if (layer) setSelected(layer.id);
    },
    zoomend: () => setZoom(map.getZoom()),
  });
  const active = layers.find((layer) => layer.id === selected);
  const maptiler = active?.id.startsWith('maptiler');

  useEffect(() => {
    // Active layers carry this credit; keep it visible even if every tile provider fails.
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

  const handleFailure = (id: BaseLayer['id']) => {
    if (selected !== id) return;
    const next = failBaseLayer(layers, id);
    setLayers(next.layers);
    setSelected(next.fallback?.id);
    setWarning(next.fallback
      ? `Seçilen katmana erişilemiyor (erişim, kota veya ağ hatası). ${next.fallback.name} katmanına geçildi.`
      : 'Harita karolarına erişilemiyor. Konum ve çizimler korunuyor; bağlantınızı kontrol edin.');
  };

  return <>
    <LayersControl position="topright">
      {layers.map((layer) => <LayersControl.BaseLayer key={layer.id} checked={selected === layer.id} name={layer.name}>
        <TileLayer url={layer.tileUrl} attribution={layer.attribution} tileSize={layer.tileSize}
          zoomOffset={layer.zoomOffset} minZoom={layer.minZoom} maxNativeZoom={layer.maxNativeZoom} maxZoom={layer.maxZoom}
          detectRetina={false} updateWhenIdle updateWhenZooming={false} keepBuffer={0}
          eventHandlers={{ tileerror: () => handleFailure(layer.id) }} />
      </LayersControl.BaseLayer>)}
    </LayersControl>
    <div ref={information} className="leaflet-bottom leaflet-left map-layer-information">
      {maptiler && <a className="leaflet-control maptiler-logo" href="https://www.maptiler.com/" target="_blank" rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
        <img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler logosu" width="100" height="30" />
      </a>}
      <div className="leaflet-control map-layer-note" role="status" aria-live="polite">
        {warning && <span>{warning}</span>}
        {active && <span>{active.name}</span>}
        {active && active.id !== 'osm' && <span>Görüntü tarihi ve yerel ayrıntı düzeyi değişebilir; sınır kadastro parseli değildir.</span>}
        {active && (zoom ?? map.getZoom()) > active.maxNativeZoom && <span>Dijital yakınlaştırma; ek görüntü ayrıntısı sağlamaz.</span>}
      </div>
    </div>
  </>;
}

export function BaseLayers() {
  const catalog = useSatelliteLayer();
  // Wait for metadata before mounting any tiles, avoiding an unnecessary OSM view before MapTiler.
  return catalog ? <ReadyLayers initial={catalog} /> : <div className="leaflet-bottom leaflet-left">
    <div className="leaflet-control map-layer-note" role="status">Harita katmanları yükleniyor…</div>
  </div>;
}
