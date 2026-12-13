import { useEffect, useState } from 'react';
import { getHealth } from '../api';
import { mapSources } from './mapLayers';

export function useSatelliteLayer() {
  const [sources, setSources] = useState<ReturnType<typeof mapSources>>();
  useEffect(() => {
    const controller = new AbortController();
    getHealth(AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])).then(mapSources).then((result) => {
      if (!controller.signal.aborted) setSources(result);
    }).catch(() => {
      if (!controller.signal.aborted) setSources(mapSources({ ok: false }));
    });
    return () => controller.abort();
  }, []);
  return sources;
}
