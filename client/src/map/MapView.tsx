import { useEffect, useState } from 'react';
import { LayersControl, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L, { type LatLngLiteral } from 'leaflet';
import { getHealth, getSatelliteLayerConfig } from '../api';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
const DEFAULT_CENTER: LatLngLiteral = { lat: 41.0082, lng: 28.9784 };

// Explicit icon: L.Icon.Default prefixes a CSS-detected path, which breaks bundled URLs in Vite dev.
const SELECTED_ICON = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

type MapViewProps = {
  selectedPosition: LatLngLiteral | null;
  onPositionSelect: (position: LatLngLiteral) => void;
};

function ClickHandler({ onPositionSelect }: Pick<MapViewProps, 'onPositionSelect'>) {
  const map = useMapEvents({
    click: ({ latlng }) => onPositionSelect({ lat: latlng.lat, lng: latlng.lng }),
    contextmenu: ({ latlng, originalEvent }) => {
      originalEvent.preventDefault();
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Adresi göster';
      button.onclick = () => {
        map.closePopup();
        onPositionSelect({ lat: latlng.lat, lng: latlng.lng });
      };
      L.popup({ autoPan: true }).setLatLng(latlng).setContent(button).openOn(map);
      button.focus({ preventScroll: true });
    },
  });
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
  const [satellite, setSatellite] = useState<ReturnType<typeof getSatelliteLayerConfig>>(null);

  useEffect(() => {
    let active = true;
    getHealth()
      .then((health) => {
        if (active) setSatellite(getSatelliteLayerConfig(health));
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
          <Marker position={selectedPosition} icon={SELECTED_ICON}>
            <Popup>Seçilen konum</Popup>
          </Marker>
        )}
      </MapContainer>
      <p className="map-note">Sınır kadastro parseli değildir.</p>
    </div>
  );
}
