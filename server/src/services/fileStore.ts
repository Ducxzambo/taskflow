import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const fileDigest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
export class FileUnavailableError extends Error {}

// The only module that knows the physical object layout. Never accept paths from HTTP.
export function privateFileStore(root = process.env.FILE_STORAGE_ROOT ?? fileURLToPath(new URL('../../storage', import.meta.url))) {
  const directory = resolve(root || fileURLToPath(new URL('../../storage', import.meta.url)));
  function path(key: string) {
    if (!/^(?:[a-f0-9-]{36}|legacy-[1-9][0-9]*)$/.test(key)) throw new Error('Invalid storage key');
    return join(directory, key + '.blob');
  }
  async function read(key: string, size: number, sha256: string) {
    try {
      const bytes = await readFile(path(key));
      if (bytes.length !== size || fileDigest(bytes) !== sha256) throw new Error('File integrity mismatch');
      return bytes;
    } catch { throw new FileUnavailableError('Attachment storage is unavailable'); }
  }
  async function put(bytes: Buffer, key: string = randomUUID()) {
    const target = path(key);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = target + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
      await rename(temporary, target);
      const sha256 = fileDigest(bytes);
      await read(key, bytes.length, sha256);
      return { storageKey: key, sha256 };
    } finally { await rm(temporary, { force: true }); }
  }
  async function oldObjects(before: Date) {
    const entries = await readdir(directory).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return []; throw error; });
    const keys: string[] = [];
    for (const entry of entries) {
      if (!/^(?:[a-f0-9-]{36}|legacy-[1-9][0-9]*)\.blob$/.test(entry)) continue;
      const info = await stat(join(directory, entry)).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return null; throw error; });
      if (info?.isFile() && info.mtime < before) keys.push(entry.slice(0, -5));
    }
    return keys;
  }
  return { put, read, oldObjects, remove: (key: string) => rm(path(key), { force: true }) };
}
