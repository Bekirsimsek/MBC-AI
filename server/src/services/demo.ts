import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { AnalysisSchema, type Analysis } from '@urban2053/shared';

export const demoDirectory = fileURLToPath(new URL('../../data/demo/', import.meta.url));
export const validDemoName = (name: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(name);

export async function loadDemo(name: string, directory = demoDirectory): Promise<Analysis | null> {
  if (!validDemoName(name)) return null;
  try {
    const parsed = AnalysisSchema.safeParse(JSON.parse(await readFile(join(directory, name + '.json'), 'utf8')));
    return parsed.success && parsed.data.is_demo ? parsed.data : null;
  } catch { return null; }
}

/** A demo is an explicitly labelled snapshot, never a replacement for a live analysis. */
export async function saveDemo(name: string, analysis: Analysis, directory = demoDirectory): Promise<Analysis> {
  if (!validDemoName(name)) throw new Error('Geçersiz demo adı.');
  const snapshot = AnalysisSchema.parse({ ...analysis, is_demo: true });
  await mkdir(directory, { recursive: true });
  const path = join(directory, name + '.json');
  const temporary = path + '.' + randomUUID() + '.tmp';
  await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  await rename(temporary, path);
  return snapshot;
}
