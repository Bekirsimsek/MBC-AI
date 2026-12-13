import { useState } from 'react';
import { LayerGroup, LayersControl, TileLayer, useMapEvents } from 'react-leaflet';
import type { getSatelliteLayerConfig } from '../api';
import { HYBRID_OSM_OPACITY, OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL, SATELLITE_HYBRID_NAME, SATELLITE_NAME, satelliteZoomNote } from './mapLayers';

export { HYBRID_OSM_OPACITY, OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from './mapLayers';

type Satellite = NonNullable<ReturnType<typeof getSatelliteLayerConfig>>;

/**
 * The map's layer switcher: map only, satellite only, or satellite with the map drawn over it (hybrid). The satellite
 * layers only appear when the server offers a satellite source. maxNativeZoom is the source's real highest zoom: past
 * it Leaflet enlarges the last real tiles instead of asking for tiles that do not exist.
 */
export function BaseLayers({ satellite, mapName = 'Harita' }: { satellite: Satellite | null; mapName?: string }) {
  const satelliteTiles = (key: string) => satellite && <TileLayer key={key} url={satellite.tileUrl} attribution={satellite.attribution}
    maxNativeZoom={satellite.maxNativeZoom} maxZoom={OSM_MAX_ZOOM} />;
  return <>
  {satellite && <SatelliteZoomNote mapName={mapName} maxNativeZoom={satellite.maxNativeZoom} />}
  <LayersControl position="topright">
    <LayersControl.BaseLayer checked name={mapName}>
      <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} maxNativeZoom={OSM_MAX_ZOOM} maxZoom={OSM_MAX_ZOOM} />
    </LayersControl.BaseLayer>
    {satellite && <LayersControl.BaseLayer name={SATELLITE_NAME}>
      {satelliteTiles('satellite')}
    </LayersControl.BaseLayer>}
    {satellite && <LayersControl.BaseLayer name={SATELLITE_HYBRID_NAME}>
      <LayerGroup>
        {satelliteTiles('hybrid-satellite')}
        <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} opacity={HYBRID_OSM_OPACITY} maxNativeZoom={OSM_MAX_ZOOM} maxZoom={OSM_MAX_ZOOM} />
      </LayerGroup>
    </LayersControl.BaseLayer>}
  </LayersControl>
  </>;
}

/** While a satellite layer is shown past the image's real detail, says why it looks blurry. */
function SatelliteZoomNote({ mapName, maxNativeZoom }: { mapName: string; maxNativeZoom: number | undefined }) {
  const [layer, setLayer] = useState(mapName);
  const map = useMapEvents({
    baselayerchange: (e) => setLayer(e.name),
    zoomend: () => setZoom(map.getZoom()),
  });
  const [zoom, setZoom] = useState(() => map.getZoom());
  const note = satelliteZoomNote(layer, zoom, maxNativeZoom);
  return note ? <div className="map-zoom-note" role="status">{note}</div> : null;
}
