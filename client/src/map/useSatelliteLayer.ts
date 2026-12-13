import { useEffect, useState } from 'react';
import { getBaseLayers, type BaseLayer } from './layerCatalog';

/** Shared, key-free catalog loader. An old backend still supplies Sentinel-2 and OSM. */
export function useSatelliteLayer() {
  const [catalog, setCatalog] = useState<{ layers: BaseLayer[]; warning: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    getBaseLayers().then((result) => { if (active) setCatalog(result); });
    return () => { active = false; };
  }, []);
  return catalog;
}
