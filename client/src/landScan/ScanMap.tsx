import { useEffect, useRef, useState } from 'react';
import { LayersControl, MapContainer, Rectangle, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { useSatelliteLayer } from '../map/useSatelliteLayer';
import L, { type LatLngLiteral, type Layer, type Map as LeafletMap } from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import 'leaflet/dist/leaflet.css';
import type { LandScan, ScanBBox } from '@urban2053/shared';
import { bboxFromBounds, clipToScanSize, CLASS_COLOR, CLASS_LABEL_TR } from './scanView';

const DEFAULT_CENTER: LatLngLiteral = { lat: 39.9334, lng: 32.8597 };

type ScanMapProps = {
  selection: ScanBBox | null;
  onSelect: (bbox: ScanBBox | null) => void;
  scan: LandScan | null;
  selectedCell: { row: number; col: number } | null;
  onCellSelect: (cell: { row: number; col: number }) => void;
  flyTo: LatLngLiteral | null;
};

/** Rectangle drawing with Geoman: one selection at a time; the drawn layer is replaced by a React rectangle. */
function RectangleTool({ onSelect, onReady }: { onSelect: (bbox: ScanBBox | null) => void; onReady: (map: LeafletMap) => void }) {
  const map = useMap();
  useEffect(() => onReady(map), [map, onReady]);
  useEffect(() => {
    map.pm.addControls({ drawControls: false, editControls: false, optionsControls: false, customControls: false });
    const created = (event: { layer: Layer }) => {
      const bounds = (event.layer as L.Rectangle).getBounds?.();
      event.layer.remove();
      onSelect(bounds ? bboxFromBounds(bounds) : null);
    };
    map.on('pm:create', created as never);
    return () => { map.off('pm:create', created as never); map.pm.removeControls(); };
  }, [map, onSelect]);
  return null;
}

function FlyTo({ target }: { target: LatLngLiteral | null }) {
  const map = useMap();
  useEffect(() => { if (target) map.flyTo(target, 15); }, [map, target]);
  return null;
}

function FitScan({ scan }: { scan: LandScan | null }) {
  const map = useMap();
  useEffect(() => {
    if (scan) map.fitBounds([[scan.bbox.south, scan.bbox.west], [scan.bbox.north, scan.bbox.east]], { padding: [20, 20] });
  }, [map, scan]);
  return null;
}

export function ScanMap({ selection, onSelect, scan, selectedCell, onCellSelect, flyTo }: ScanMapProps) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const onReady = useRef((m: LeafletMap) => setMap(m)).current;
  const satellite = useSatelliteLayer();

  function selectVisible() {
    if (!map) return;
    // A wide view is cut to the centred 2 km × 2 km square the scan accepts.
    onSelect(clipToScanSize(bboxFromBounds(map.getBounds())));
  }

  return (
    <div className="scan-map-block">
      <div className="drawing-controls" role="toolbar" aria-label="Bölge seçme araçları">
        <button type="button" onClick={() => map?.pm.enableDraw('Rectangle')} disabled={!map}>Dikdörtgen çiz</button>
        <button type="button" onClick={selectVisible} disabled={!map} title="Geniş görünümde ortadaki 2 km × 2 km seçilir">Ekrandaki alanı seç</button>
        <button type="button" onClick={() => { map?.pm.disableDraw(); onSelect(null); }} disabled={!selection}>Seçimi temizle</button>
      </div>
      <div className="map-wrapper scan-map-wrapper">
        <MapContainer center={DEFAULT_CENTER} zoom={14} scrollWheelZoom className="map-view scan-map">
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="Harita">
              <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
            </LayersControl.BaseLayer>
            {satellite && <LayersControl.BaseLayer name="Uydu (Sentinel-2, 10 m)">
              <TileLayer url={satellite.tileUrl} attribution={satellite.attribution} maxNativeZoom={satellite.maxNativeZoom} maxZoom={19} />
            </LayersControl.BaseLayer>}
          </LayersControl>
          <RectangleTool onSelect={onSelect} onReady={onReady} />
          <FlyTo target={flyTo} />
          <FitScan scan={scan} />
          {selection && !scan && <Rectangle bounds={[[selection.south, selection.west], [selection.north, selection.east]]} pathOptions={{ color: '#176b3a', weight: 2, dashArray: '6 6', fillOpacity: 0.05, interactive: false, pmIgnore: true } as L.PathOptions} />}
          {scan?.cells.map((cell) => {
            const active = selectedCell?.row === cell.row && selectedCell?.col === cell.col;
            return <Rectangle
              key={`${cell.row}-${cell.col}`}
              bounds={[[cell.bounds.south, cell.bounds.west], [cell.bounds.north, cell.bounds.east]]}
              pathOptions={{ color: active ? '#0f3d24' : '#ffffff', weight: active ? 3 : 0.6, fillColor: CLASS_COLOR[cell.class], fillOpacity: cell.class === 'unsuitable' ? 0.35 : 0.55, pmIgnore: true } as L.PathOptions}
              eventHandlers={{ click: () => onCellSelect({ row: cell.row, col: cell.col }) }}
            >
              <Tooltip sticky>{CLASS_LABEL_TR[cell.class]}</Tooltip>
            </Rectangle>;
          })}
        </MapContainer>
      </div>
    </div>
  );
}
