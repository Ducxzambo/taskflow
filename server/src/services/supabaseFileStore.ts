import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { fileDigest, FileUnavailableError, objectName, storageKeyPattern } from './storageObject.js';

const configuration = z.object({
  SUPABASE_URL: z.string().regex(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/),
  SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
  SUPABASE_STORAGE_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
});
const bucketInfo = z.object({ id: z.string(), public: z.literal(false) });
const listedObjects = z.array(z.object({ name: z.string(), updated_at: z.string().nullable(), id: z.string().nullable() }));

export function supabaseFileStore(env: NodeJS.ProcessEnv = process.env, send = fetch) {
  const config = configuration.safeParse(env);
  if (!config.success) throw new Error('Incomplete private storage configuration');
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_STORAGE_BUCKET: bucket } = config.data;
  const base = new URL('/storage/v1/', SUPABASE_URL);
  async function request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('apikey', SUPABASE_SECRET_KEY);
    try {
      return await send(new URL(path, base), {
        ...init, headers, redirect: 'error', signal: AbortSignal.timeout(15_000),
      });
    } catch { throw new FileUnavailableError('Attachment storage is unavailable'); }
  }
  async function requireSuccess(response: Response) {
    if (response.ok) return response;
    await response.body?.cancel();
    throw new FileUnavailableError('Attachment storage is unavailable');
  }
  async function verifyPrivateBucket() {
    const response = await requireSuccess(await request('bucket/' + bucket));
    const info = bucketInfo.safeParse(await response.json());
    if (!info.success || info.data.id !== bucket) throw new Error('Private attachment bucket required');
  }
  async function read(key: string, size: number, sha256: string) {
    const path = 'object/authenticated/' + bucket + '/' + objectName(key);
    try {
      const response = await requireSuccess(await request(path));
      const reader = response.body?.getReader();
      if (!reader) throw new Error('Missing file');
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.length;
        if (length > size) {
          await reader.cancel();
          throw new Error('Oversized file');
        }
        chunks.push(chunk.value);
      }
      const bytes = Buffer.concat(chunks, length);
      if (length !== size || fileDigest(bytes) !== sha256) throw new Error('File integrity mismatch');
      return bytes;
    } catch { throw new FileUnavailableError('Attachment storage is unavailable'); }
  }
  async function put(bytes: Buffer, key: string = randomUUID(), contentType = 'application/octet-stream') {
    const response = await request('object/' + bucket + '/' + objectName(key), {
      method: 'POST', headers: { 'content-type': contentType, 'x-upsert': 'false' },
      body: new Uint8Array(bytes),
    });
    // A retried legacy export can encounter the immutable object from its previous attempt.
    if (!response.ok && key.startsWith('legacy-') && [400, 409].includes(response.status)) {
      await response.body?.cancel();
    } else {
      await (await requireSuccess(response)).body?.cancel();
    }
    const sha256 = fileDigest(bytes);
    await read(key, bytes.length, sha256);
    return { storageKey: key, sha256 };
  }
  async function oldObjects(before: Date) {
    const keys: string[] = [];
    const limit = 100;
    for (let offset = 0; ; offset += limit) {
      const response = await requireSuccess(await request('object/list/' + bucket, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prefix: '', limit, offset, sortBy: { column: 'name', order: 'asc' } }),
      }));
      const objects = listedObjects.parse(await response.json());
      for (const object of objects) {
        const key = object.name.slice(0, -5);
        if (object.id && object.updated_at && Date.parse(object.updated_at) < before.getTime()
            && object.name.endsWith('.blob') && storageKeyPattern.test(key)) keys.push(key);
      }
      if (objects.length < limit) return keys;
    }
  }
  async function remove(key: string) {
    const response = await requireSuccess(await request('object/' + bucket, {
      method: 'DELETE', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prefixes: [objectName(key)] }),
    }));
    await response.body?.cancel();
  }
  return { put, read, oldObjects, remove, verifyPrivateBucket };
}
