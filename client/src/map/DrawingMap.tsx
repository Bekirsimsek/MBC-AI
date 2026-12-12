import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import type { Layer, LatLng, LatLngLiteral } from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import 'leaflet/dist/leaflet.css';
import type { GeometryMode } from '@urban2053/shared';
import { lineStringFromLatLngs, polygonFromLatLngs, type DrawRole, type DrawnGeometry } from './drawTools';

type DrawingMapProps = {
  mode: GeometryMode;
  layers: readonly DrawnGeometry[];
  onLayersChange: (layers: DrawnGeometry[]) => void;
};

const CENTER: LatLngLiteral = { lat: 41.0082, lng: 28.9784 };

function layerGeometry(layer: Layer): DrawnGeometry['geometry'] | null {
  const geoJson = (layer as Layer & { toGeoJSON: () => GeoJSON.Feature }).toGeoJSON();
  if (geoJson.geometry.type === 'LineString') return { type: 'LineString', coordinates: geoJson.geometry.coordinates as [number, number][] };
  if (geoJson.geometry.type === 'Polygon') return { type: 'Polygon', coordinates: geoJson.geometry.coordinates as [number, number][][] };
  return null;
}

function Controls({ mode, pendingRole, onDone }: { mode: GeometryMode; pendingRole: React.MutableRefObject<DrawRole | null>; onDone: () => void }) {
  const map = useMap();
  const startDraw = (role: DrawRole, shape: 'Line' | 'Polygon') => {
    pendingRole.current = role;
    map.pm.enableDraw(shape, { snappable: true });
  };
  return (
    <div className="drawing-controls" role="toolbar" aria-label="Çizim araçları">
      {mode === 'corridor' ? <>
        <button type="button" onClick={() => startDraw('corridor-site', 'Line')}>Merkez çizgisi çiz</button>
        <button type="button" onClick={() => startDraw('corridor-section', 'Line')}>Enkesit çiz</button>
      </> : <>
        <button type="button" onClick={() => startDraw('polygon-site', 'Polygon')}>Saha sınırı çiz</button>
        <button type="button" onClick={() => startDraw('polygon-protected', 'Polygon')}>Korunan alan çiz</button>
      </>}
      <button type="button" onClick={() => map.pm.enableGlobalEditMode()}>Düzenle</button>
      <button type="button" onClick={() => map.pm.enableGlobalRemovalMode()}>Sil</button>
      <button type="button" onClick={() => { map.pm.disableGlobalEditMode(); map.pm.disableGlobalRemovalMode(); map.pm.disableDraw(); onDone(); }}>Araçları kapat</button>
    </div>
  );
}

function GeomanController({ mode, layers, onLayersChange }: DrawingMapProps) {
  const map = useMap();
  const pendingRole = useRef<DrawRole | null>(null);
  const leafletLayers = useRef(new Map<string, Layer>());

  useEffect(() => {
    map.pm.addControls({ drawControls: false, editControls: false, optionsControls: false, customControls: false });
    const sync = () => {
      const next = [...leafletLayers.current.entries()].flatMap(([id, layer]) => {
        const geometry = layerGeometry(layer);
        const role = (layer as Layer & { c4Role?: DrawRole }).c4Role;
        return geometry && role ? [{ id, role, geometry }] : [];
      });
      onLayersChange(next);
    };
    const handleCreate = (event: { layer: Layer }) => {
      const role = pendingRole.current;
      pendingRole.current = null;
      if (!role) {
        event.layer.remove();
        return;
      }
      const id = crypto.randomUUID();
      (event.layer as Layer & { c4Role?: DrawRole }).c4Role = role;
      leafletLayers.current.set(id, event.layer);
      event.layer.on('pm:edit', sync);
      event.layer.on('pm:remove', () => { leafletLayers.current.delete(id); sync(); });
      sync();
    };
    map.on('pm:create', handleCreate as never);
    map.on('pm:globaleditmodetoggled', sync as never);
    return () => {
      map.off('pm:create', handleCreate as never);
      map.off('pm:globaleditmodetoggled', sync as never);
      map.pm.removeControls();
      leafletLayers.current.clear();
    };
  }, [map, onLayersChange]);

  useEffect(() => {
    const desired = new Set(layers.map((layer) => layer.id));
    for (const [id, layer] of leafletLayers.current) {
      if (!desired.has(id)) {
        layer.remove();
        leafletLayers.current.delete(id);
      }
    }
  }, [layers]);

  return <Controls mode={mode} pendingRole={pendingRole} onDone={() => undefined} />;
}

export function DrawingMap({ mode, layers, onLayersChange }: DrawingMapProps) {
  return (
    <div className="drawing-map-wrapper">
      <MapContainer center={CENTER} zoom={13} scrollWheelZoom className="drawing-map">
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
        <GeomanController mode={mode} layers={layers} onLayersChange={onLayersChange} />
      </MapContainer>
      <p className="map-attribution-note">© OpenStreetMap contributors</p>
    </div>
  );
}
