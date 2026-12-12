import { useEffect, useState } from 'react';
import { LayersControl, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { LatLngLiteral } from 'leaflet';
import { getHealth } from '../api';
import 'leaflet/dist/leaflet.css';

const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
const DEFAULT_CENTER: LatLngLiteral = { lat: 41.0082, lng: 28.9784 };

type MapViewProps = {
  selectedPosition: LatLngLiteral | null;
  onPositionSelect: (position: LatLngLiteral) => void;
};

function ClickHandler({ onPositionSelect }: Pick<MapViewProps, 'onPositionSelect'>) {
  useMapEvents({ click: (event) => onPositionSelect({ lat: event.latlng.lat, lng: event.latlng.lng }) });
  return null;
}

function CenterOnPosition({ position }: { position: LatLngLiteral | null }) {
  const map = useMap();

  useEffect(() => {
    if (position) map.flyTo(position, Math.max(map.getZoom(), 13));
  }, [map, position]);

  return null;
}

export function MapView({ selectedPosition, onPositionSelect }: MapViewProps) {
  const [satellite, setSatellite] = useState<{ tileUrl: string; attribution: string } | null>(null);

  useEffect(() => {
    let active = true;
    getHealth()
      .then((health) => {
        if (active && health.satellite_configured === true && health.satellite_tile_url) {
          setSatellite({ tileUrl: health.satellite_tile_url, attribution: health.satellite_attribution ?? '' });
        }
      })
      .catch(() => {
        // The normal OSM layer remains usable when health is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="map-wrapper">
      <MapContainer center={selectedPosition ?? DEFAULT_CENTER} zoom={13} scrollWheelZoom className="map-view">
        <LayersControl position="topright">
          <LayersControl.BaseLayer checked name="OpenStreetMap">
            <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={OSM_ATTRIBUTION} />
          </LayersControl.BaseLayer>
          {satellite && (
            <LayersControl.BaseLayer name="Uydu">
              <TileLayer url={satellite.tileUrl} attribution={satellite.attribution} />
            </LayersControl.BaseLayer>
          )}
        </LayersControl>
        <CenterOnPosition position={selectedPosition} />
        <ClickHandler onPositionSelect={onPositionSelect} />
        {selectedPosition && (
          <Marker position={selectedPosition}>
            <Popup>Seçilen konum</Popup>
          </Marker>
        )}
      </MapContainer>
      <p className="map-note">Sınır kadastro parseli değildir.</p>
      <p className="map-attribution">© OpenStreetMap contributors</p>
    </div>
  );
}
