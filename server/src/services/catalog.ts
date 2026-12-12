import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { validateCatalog } from '@urban2053/shared';

export const catalogDirectory = fileURLToPath(new URL('../../data/catalog/', import.meta.url));
export async function loadCatalog(directory = catalogDirectory): Promise<ReturnType<typeof validateCatalog>> {
  try {
    const [plants, interventions] = await Promise.all(['plants.json', 'interventions.json'].map(async (name) =>
      JSON.parse(await readFile(join(directory, name), 'utf8')) as unknown));
    return validateCatalog(plants, interventions);
  } catch {
    return { ok: false, errors: [{ code: 'CATALOG_UNAVAILABLE', message_tr: 'Kaynaklı katalog henüz hazır değil.' }] };
  }
}
