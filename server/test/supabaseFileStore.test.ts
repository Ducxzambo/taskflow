import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseFileStore } from '../src/services/supabaseFileStore.js';
import { fileDigest, FileUnavailableError } from '../src/services/storageObject.js';

const bucket = 'taskflow-attachments';
const env = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_fixture', SUPABASE_STORAGE_BUCKET: bucket };
const pdf = Buffer.from('%PDF-1.7');
const hash = fileDigest(pdf);

test('a second store downloads the original bytes and immutable legacy exports can retry', async () => {
  let persisted: Buffer | undefined;
  const send: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    assert.equal(new Headers(init?.headers).get('apikey'), env.SUPABASE_SECRET_KEY);
    assert.equal(init?.redirect, 'error');
    if (init?.method === 'POST') {
      assert.equal(path, '/storage/v1/object/' + bucket + '/legacy-1.blob');
      assert.equal(new Headers(init.headers).get('x-upsert'), 'false');
      assert.equal(new Headers(init.headers).get('content-type'), 'application/pdf');
      if (persisted) return new Response(null, { status: 409 });
      persisted = Buffer.from(init.body as Uint8Array);
      return Response.json({});
    }
    assert.equal(path, '/storage/v1/object/authenticated/' + bucket + '/legacy-1.blob');
    return new Response(new Uint8Array(persisted!));
  };
  const first = supabaseFileStore(env, send);
  assert.deepEqual(await first.put(pdf, 'legacy-1', 'application/pdf'), { storageKey: 'legacy-1', sha256: hash });
  const restarted = supabaseFileStore(env, send);
  assert.deepEqual(await restarted.read('legacy-1', pdf.length, hash), pdf);
  await restarted.put(pdf, 'legacy-1', 'application/pdf');
  await assert.rejects(restarted.put(Buffer.from('different'), 'legacy-1', 'application/pdf'), FileUnavailableError);
  await assert.rejects(restarted.read('legacy-1', pdf.length - 1, hash), FileUnavailableError);
  await assert.rejects(restarted.read('legacy-1', pdf.length, 'wrong'), FileUnavailableError);
  await assert.rejects(restarted.remove('../escape'), /Invalid storage key/);
});

test('startup requires the configured private bucket and a hosted HTTPS origin', async () => {
  for (const [id, isPublic, ok] of [[bucket, false, true], [bucket, true, false], ['other', false, false]] as const) {
    const store = supabaseFileStore(env, async url => {
      assert.equal(new URL(String(url)).pathname, '/storage/v1/bucket/' + bucket);
      return Response.json({ id, public: isPublic });
    });
    if (ok) await store.verifyPrivateBucket();
    else await assert.rejects(store.verifyPrivateBucket(), /Private attachment bucket required/);
  }
  assert.throws(() => supabaseFileStore({ ...env, SUPABASE_URL: 'https://elsewhere.example' }));
  assert.throws(() => supabaseFileStore({ ...env, SUPABASE_SECRET_KEY: '' }));
  await assert.rejects(supabaseFileStore(env, async () => new Response(null, { status: 403 })).verifyPrivateBucket(), FileUnavailableError);
});

test('reconciliation paginates and selects only old managed files, removal targets one key', async () => {
  const offsets: number[] = [];
  const old = { id: 'object', updated_at: '2025-01-01T00:00:00Z' };
  const store = supabaseFileStore(env, async (url, init) => {
    if (init?.method === 'DELETE') {
      assert.equal(new URL(String(url)).pathname, '/storage/v1/object/' + bucket);
      assert.deepEqual(JSON.parse(String(init.body)), { prefixes: ['legacy-4.blob'] });
      return Response.json([]);
    }
    const { offset, limit } = JSON.parse(String(init?.body));
    assert.equal(new URL(String(url)).pathname, '/storage/v1/object/list/' + bucket);
    offsets.push(offset);
    return Response.json(offset === 0 ? Array.from({ length: limit }, () => ({ ...old, name: 'unrelated.txt' })) : [
      { ...old, name: 'legacy-4.blob' }, { ...old, name: 'legacy-5.blob', updated_at: '2026-03-01' },
      { ...old, name: 'legacy-6.blob', id: null },
    ]);
  });
  assert.deepEqual(await store.oldObjects(new Date('2026-01-01')), ['legacy-4']);
  assert.deepEqual(offsets, [0, 100]);
  await store.remove('legacy-4');
});
