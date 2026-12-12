import { useEffect, useState } from 'react';
import { getHealth, getSatelliteLayerConfig } from '../api';

/** The satellite base layer the server offers (open Sentinel-2 by default); null while unknown or unavailable. */
export function useSatelliteLayer() {
  const [satellite, setSatellite] = useState<ReturnType<typeof getSatelliteLayerConfig>>(null);
  useEffect(() => {
    let active = true;
    getHealth().then((health) => { if (active) setSatellite(getSatelliteLayerConfig(health)); })
      .catch(() => { /* The OSM layer stays usable when health is unavailable. */ });
    return () => { active = false; };
  }, []);
  return satellite;
}
