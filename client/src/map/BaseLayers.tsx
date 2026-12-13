import { useEffect } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import { HYBRID_OSM_OPACITY, OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL, type mapSources } from './mapLayers';

export { HYBRID_OSM_OPACITY, OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from './mapLayers';

type Sources = ReturnType<typeof mapSources>;

export function BaseLayers({ satellite: sources, mapName = 'Harita' }: { satellite?: Sources; mapName?: string }) {
  const map = useMap();
  useEffect(() => {
    if (!sources) return;
    const { satellite, hybrid, sentinel } = sources;
    const common = { maxZoom: OSM_MAX_ZOOM, updateWhenIdle: true };
    const osm = L.tileLayer(OSM_TILE_URL, common);
    const layers: Record<string, L.Layer> = { [mapName]: osm };
    const credits = '<a href="https://www.openstreetmap.org/copyright">' + OSM_ATTRIBUTION + '</a>';
    map.attributionControl.addAttribution(credits);

    const logo = new L.Control({ position: 'bottomleft' });
    logo.onAdd = () => {
      const link = L.DomUtil.create('a');
      link.href = 'https://www.maptiler.com/';
      link.target = '_blank';
      link.rel = 'noopener';
      const image = L.DomUtil.create('img', '', link);
      image.src = 'https://api.maptiler.com/resources/logo.svg';
      image.alt = 'MapTiler';
      image.width = 100;
      L.DomEvent.disableClickPropagation(link);
      return link;
    };

    const provider: L.TileLayer[] = [];
    for (const [name, source] of [['Uydu (MapTiler)', satellite], ['Hibrit (MapTiler)', hybrid]] as const) {
      if (!source) continue;
      const { url, ...options } = source;
      const layer = L.tileLayer(url, { ...common, ...options });
      layer.on('add', () => logo.addTo(map)).on('remove', () => logo.remove());
      layers[name] = layer;
      provider.push(layer);
    }

    const sentinelTiles = () => sentinel && L.tileLayer(sentinel.tileUrl, {
      ...common, attribution: sentinel.attribution, maxNativeZoom: sentinel.maxNativeZoom,
    });
    const backup = sentinelTiles();
    const underlay = sentinelTiles();
    if (backup && underlay) {
      layers['Uydu (Sentinel-2, 10 m)'] = backup;
      const composite = L.layerGroup([
        underlay, L.tileLayer(OSM_TILE_URL, { ...common, opacity: HYBRID_OSM_OPACITY }),
      ]);
      layers['Sentinel-2 + harita (hibrit)'] = composite;
      underlay.on('tileerror', () => fallback(composite, osm));
    }
    const control = L.control.layers(layers).addTo(map);
    // Only react to errors on the visible base. A late response must never replace a user's selection.
    const fallback = (active: L.Layer, next: L.Layer) => {
      if (!map.hasLayer(active)) return;
      map.removeLayer(active);
      control.removeLayer(active);
      next.addTo(map);
    };
    for (const layer of provider) layer.on('tileerror', () => fallback(layer, backup ?? osm));
    backup?.on('tileerror', () => fallback(backup, osm));
    (provider[0] ?? osm).addTo(map);
    return () => {
      control.remove();
      logo.remove();
      for (const layer of Object.values(layers)) map.removeLayer(layer);
      map.attributionControl.removeAttribution(credits);
    };
  }, [map, sources, mapName]);
  return null;
}
