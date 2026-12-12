import { useEffect, useRef, useState } from 'react';
import { LayersControl, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import { useSatelliteLayer } from './useSatelliteLayer';
import L, { type Layer, type LatLngLiteral, type Map as LeafletMap } from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import 'leaflet/dist/leaflet.css';
import type { GeometryMode, LineString } from '@urban2053/shared';
import { createLayerId, type DrawRole, type DrawnGeometry } from './drawTools';

type DrawingMapProps = {
  mode: GeometryMode;
  layers: readonly DrawnGeometry[];
  onLayersChange: (layers: DrawnGeometry[]) => void;
  /** Location chosen in the location step; the drawing map opens there. */
  center?: LatLngLiteral | null;
  /** Corridor: also offer drawing the road and today's sidewalk across by hand (hard at map scale, so hidden by default). */
  advanced?: boolean;
  /** Corridor: building-to-building line estimated from the map, shown for orientation only. */
  estimatedSection?: LineString | null;
};

const DEFAULT_CENTER: LatLngLiteral = { lat: 41.0082, lng: 28.9784 };
const DEFAULT_ZOOM = 13;
const SITE_ZOOM = 18;

function layerGeometry(layer: Layer): DrawnGeometry['geometry'] | null {
  const geoJson = (layer as Layer & { toGeoJSON: () => GeoJSON.Feature }).toGeoJSON();
  if (geoJson.geometry.type === 'LineString') return { type: 'LineString', coordinates: geoJson.geometry.coordinates as [number, number][] };
  if (geoJson.geometry.type === 'Polygon') return { type: 'Polygon', coordinates: geoJson.geometry.coordinates as [number, number][][] };
  return null;
}

/** Road cross-sections are drawn dashed blue so they are not mistaken for sidewalk sections. */
function styleForRole(layer: Layer, role: DrawRole) {
  if (role === 'corridor-road' && 'setStyle' in layer) (layer as L.Path).setStyle({ color: '#1d4ed8', dashArray: '6 6', weight: 4 });
}

type ControlsProps = { map: LeafletMap; mode: GeometryMode; pendingRole: React.MutableRefObject<DrawRole | null>; advanced: boolean };

// Rendered outside the map container so it never covers the zoom control and its clicks never reach the map.
function Controls({ map, mode, pendingRole, advanced }: ControlsProps) {
  const startDraw = (role: DrawRole, shape: 'Line' | 'Polygon') => {
    pendingRole.current = role;
    map.pm.enableDraw(shape, { snappable: true });
  };
  return (
    <div className="drawing-controls" role="toolbar" aria-label="Çizim araçları">
      {mode === 'corridor' ? <>
        <button type="button" onClick={() => startDraw('corridor-site', 'Line')}>Sokak boyunca çizgi çiz</button>
        {advanced && <button type="button" onClick={() => startDraw('corridor-road', 'Line')}>Yolu enine çiz (binadan binaya)</button>}
        {advanced && <button type="button" onClick={() => startDraw('corridor-section', 'Line')}>Kaldırımı enine çiz</button>}
      </> : <>
        <button type="button" onClick={() => startDraw('polygon-site', 'Polygon')}>1. Alanın sınırını çiz</button>
        <button type="button" onClick={() => startDraw('polygon-protected', 'Polygon')}>2. Dokunulmayacak yeri çiz (isteğe bağlı)</button>
      </>}
      <button type="button" onClick={() => map.pm.enableGlobalEditMode()}>Düzenle</button>
      <button type="button" onClick={() => map.pm.enableGlobalRemovalMode()}>Sil</button>
      <button type="button" onClick={() => { map.pm.disableGlobalEditMode(); map.pm.disableGlobalRemovalMode(); map.pm.disableDraw(); }}>Bitti</button>
    </div>
  );
}

type GeomanControllerProps = Omit<DrawingMapProps, 'mode' | 'center'> & {
  pendingRole: React.MutableRefObject<DrawRole | null>;
  onMapReady: (map: LeafletMap) => void;
};

function GeomanController({ layers, onLayersChange, pendingRole, onMapReady }: GeomanControllerProps) {
  const map = useMap();
  const leafletLayers = useRef(new Map<string, Layer>());
  const initialLayers = useRef(layers);

  useEffect(() => onMapReady(map), [map, onMapReady]);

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
      const id = createLayerId();
      (event.layer as Layer & { c4Role?: DrawRole }).c4Role = role;
      styleForRole(event.layer, role);
      leafletLayers.current.set(id, event.layer);
      event.layer.on('pm:edit', sync);
      event.layer.on('pm:remove', () => { leafletLayers.current.delete(id); sync(); });
      sync();
    };
    // Layers that already exist when the map mounts (a saved geometry) are drawn so they can be edited again.
    for (const drawn of initialLayers.current) {
      const layer = L.geoJSON(drawn.geometry).getLayers()[0];
      if (!layer) continue;
      (layer as Layer & { c4Role?: DrawRole }).c4Role = drawn.role;
      styleForRole(layer, drawn.role);
      layer.addTo(map);
      leafletLayers.current.set(drawn.id, layer);
      layer.on('pm:edit', sync);
      layer.on('pm:remove', () => { leafletLayers.current.delete(drawn.id); sync(); });
    }
    map.on('pm:create', handleCreate as never);
    map.on('pm:globaleditmodetoggled', sync as never);
    return () => {
      map.off('pm:create', handleCreate as never);
      map.off('pm:globaleditmodetoggled', sync as never);
      map.pm.removeControls();
      // Remove what this effect put on the map, so a re-run (React StrictMode) does not draw layers twice.
      for (const layer of leafletLayers.current.values()) layer.remove();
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

  return null;
}

function CenterOnLocation({ center }: { center: LatLngLiteral | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView(center, Math.max(map.getZoom(), SITE_ZOOM));
  }, [map, center]);
  return null;
}

export function DrawingMap({ mode, layers, onLayersChange, center = null, advanced = false, estimatedSection = null }: DrawingMapProps) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const pendingRole = useRef<DrawRole | null>(null);
  const satellite = useSatelliteLayer();
  return (
    <div className="drawing-map-block">
      {map && <Controls map={map} mode={mode} pendingRole={pendingRole} advanced={advanced} />}
      <div className="drawing-map-wrapper">
        <MapContainer center={center ?? DEFAULT_CENTER} zoom={center ? SITE_ZOOM : DEFAULT_ZOOM} scrollWheelZoom className="drawing-map">
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="Harita">
              <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
            </LayersControl.BaseLayer>
            {satellite && <LayersControl.BaseLayer name="Uydu (Sentinel-2, 10 m)">
              <TileLayer url={satellite.tileUrl} attribution={satellite.attribution} maxNativeZoom={satellite.maxNativeZoom} maxZoom={19} />
            </LayersControl.BaseLayer>}
          </LayersControl>
          <CenterOnLocation center={center} />
          {estimatedSection && <Polyline positions={estimatedSection.coordinates.map(([lon, lat]) => [lat, lon] as [number, number])} pathOptions={{ color: '#c2410c', dashArray: '3 6', weight: 3, interactive: false, pmIgnore: true } as L.PathOptions} />}
          <GeomanController layers={layers} onLayersChange={onLayersChange} pendingRole={pendingRole} onMapReady={setMap} />
        </MapContainer>
        {mode === 'polygon' && <p className="map-note">Sınır kadastro parseli değildir.</p>}
      </div>
    </div>
  );
}
