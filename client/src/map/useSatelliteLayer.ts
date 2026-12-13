import { useEffect, useState } from 'react';
import { availableBaseLayers, getBaseLayers, type BaseLayer } from './baseLayers';

/** Shared, key-free catalog loader. An old backend still supplies Sentinel-2 and OSM. */
export function useSatelliteLayer() {
  const [catalog, setCatalog] = useState<{ layers: BaseLayer[]; warning: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    getBaseLayers().then((result) => { if (active) setCatalog({ ...result, layers: availableBaseLayers(result.layers) }); });
    return () => { active = false; };
  }, []);
  return catalog;
}
