import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCityProfile, CityDataSchema, type CityData, type CityProfile } from '@urban2053/shared';

/** Cached open data per city (committed so the feature works offline); refreshed with `npm run warm:cities -w server`. */
export const cityDirectory = fileURLToPath(new URL('../../data/cities/', import.meta.url));
export const validCityId = (id: string) => /^[a-z-]{2,40}$/.test(id);

export interface CitySource {
  list(): Promise<{ id: string; name_tr: string; fetched_at: string }[]>;
  profile(id: string): Promise<CityProfile | null>;
}

async function readCity(directory: string, id: string): Promise<CityData | null> {
  if (!validCityId(id)) return null;
  try {
    const parsed = CityDataSchema.safeParse(JSON.parse(await readFile(join(directory, id + '.json'), 'utf8')));
    return parsed.success && parsed.data.id === id ? parsed.data : null;
  } catch { return null; }
}

export function createCitySource(directory = cityDirectory): CitySource {
  return {
    async list() {
      let files: string[] = [];
      try { files = (await readdir(directory)).filter((f) => f.endsWith('.json')); } catch { return []; }
      const rows = await Promise.all(files.map((f) => readCity(directory, f.slice(0, -5))));
      return rows.filter((r): r is CityData => r !== null)
        .map((r) => ({ id: r.id, name_tr: r.name_tr, fetched_at: r.fetched_at }))
        .sort((a, b) => a.name_tr.localeCompare(b.name_tr, 'tr'));
    },
    async profile(id) {
      const data = await readCity(directory, id);
      return data ? buildCityProfile(data) : null;
    },
  };
}
