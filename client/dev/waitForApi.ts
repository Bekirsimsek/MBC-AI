import { getHealth } from '../src/api.ts';

export const API_ORIGIN = 'http://localhost:3001';

// The Vite proxy is not listening yet. Probe Express directly without logging the health payload.
export async function waitForApi(deadline = AbortSignal.timeout(30_000)) {
  while (!deadline.aborted) {
    try {
      const health = await getHealth(AbortSignal.any([deadline, AbortSignal.timeout(1500)]), API_ORIGIN);
      if (health?.ok === true) return;
    } catch {
      // Express may still be loading. Retry transient connection errors until the deadline.
    }
    if (!deadline.aborted) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Sunucu 3001 portunda hazır olmadı. PORT ayarını ve [server] çıktısını kontrol edin.');
}
