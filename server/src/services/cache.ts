import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const cacheDirectory = fileURLToPath(new URL('../../data/cache/', import.meta.url));
export const cacheKey = (value: string) => createHash('sha256').update(value).digest('hex');

export async function readCache(directory: string, key: string): Promise<unknown> {
  try { return JSON.parse(await readFile(join(directory, key + '.json'), 'utf8')); }
  catch { return null; }
}
export async function writeCache(directory: string, key: string, value: unknown): Promise<void> {
  const file = join(directory, key + '.json');
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(temporary, JSON.stringify(value), 'utf8');
    await rename(temporary, file);
  } catch {
    // Cache failures must not prevent a live analysis.
  } finally { await unlink(temporary).catch(() => undefined); }
}

/** Share only overlapping loads within one service, including cache reads and failed attempts. */
export function singleFlight<T>() {
  const pending = new Map<string, Promise<T>>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const existing = pending.get(key);
    if (existing) return existing;
    const task = load().finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}
