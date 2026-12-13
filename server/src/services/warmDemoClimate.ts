import { loadDemo, demoDirectory } from './demo.js';
import { publicDataTransport } from './publicDataTransport.js';
import { createClimateService } from './openMeteo.js';
import { cacheDirectory } from './cache.js';

export async function warmDemoClimate(names: string[], directory = demoDirectory, cache = cacheDirectory,
  fetcher: typeof fetch = publicDataTransport(process.env), clock = () => new Date()) {
  const climate = createClimateService(fetcher, cache, clock);
  const cacheOnly = createClimateService(async () => { throw new Error('Offline verification'); }, cache, clock);
  const results: { name: string; ok: boolean; message: string }[] = [];
  for (const name of [...new Set(names)]) {
    const demo = await loadDemo(name, directory);
    if (!demo || demo.id.startsWith('fixture-')) {
      results.push({ name, ok: false, message: 'Gerçek kayıtlı demo bulunamadı; örnek veri kullanılmaz.' }); continue;
    }
    const summary = await climate(demo.location);
    const verified = summary && await cacheOnly(demo.location);
    results.push({ name, ok: Boolean(verified),
      message: verified ? 'İklim önbelleği çevrimdışı okunabiliyor.' : 'İklim önbelleği doğrulanamadı.' });
  }
  return results;
}
