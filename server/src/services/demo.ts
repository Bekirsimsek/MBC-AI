import { mkdir, readFile, readdir, link, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { AnalysisSchema, type Analysis, type DemoSummary } from '@urban2053/shared';

export const demoDirectory = fileURLToPath(new URL('../../data/demo/', import.meta.url));
export const validDemoName = (name: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(name);

export async function loadDemo(name: string, directory = demoDirectory): Promise<Analysis | null> {
  if (!validDemoName(name)) return null;
  try {
    const parsed = AnalysisSchema.safeParse(JSON.parse(await readFile(join(directory, name + '.json'), 'utf8')));
    return parsed.success && parsed.data.is_demo ? parsed.data : null;
  } catch { return null; }
}

/** Every valid demo on disk, newest first; files that fail the schema are skipped. Reads local files only. */
export async function listDemos(directory = demoDirectory): Promise<DemoSummary[]> {
  const files = await readdir(directory).catch(() => [] as string[]);
  const names = files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(validDemoName);
  const demos = await Promise.all(names.map(async (name) => ({ name, analysis: await loadDemo(name, directory) })));
  return demos.flatMap(({ name, analysis }) => analysis ? [{
    name, label: analysis.location.label ?? null, mode: analysis.mode,
    fixture: analysis.id.startsWith('fixture'), created_at: analysis.created_at,
  }] : []).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** A demo is an explicitly labelled snapshot, never a replacement for a live analysis. */
export async function saveDemo(name: string, analysis: Analysis, directory = demoDirectory): Promise<Analysis> {
  if (!validDemoName(name)) throw new Error('Geçersiz demo adı.');
  const snapshot = AnalysisSchema.parse({ ...analysis, is_demo: true });
  await mkdir(directory, { recursive: true });
  const path = join(directory, name + '.json');
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    // Atomic publish without overwriting an existing curated demo.
    await link(temporary, path);
  } finally { await unlink(temporary).catch(() => undefined); }
  return snapshot;
}
