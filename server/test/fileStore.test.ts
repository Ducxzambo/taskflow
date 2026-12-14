import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { privateFileStore, FileUnavailableError } from '../src/services/fileStore.js';

test('private objects survive a new store instance, detect corruption, and delete idempotently', async () => {
  await mkdir('work', { recursive: true });
  const root = await mkdtemp('work/file-store-');
  const bytes = Buffer.from('%PDF-1.7\n%%EOF');
  const file = await privateFileStore(root).put(bytes);
  assert.deepEqual(await privateFileStore(root).read(file.storageKey, bytes.length, file.sha256), bytes);
  await writeFile(join(root, file.storageKey + '.blob'), 'corrupted');
  await assert.rejects(privateFileStore(root).read(file.storageKey, bytes.length, file.sha256), FileUnavailableError);
  await privateFileStore(root).remove(file.storageKey);
  await privateFileStore(root).remove(file.storageKey);
  await assert.rejects(privateFileStore(root).put(bytes, '../outside'), /Invalid storage key/);
});

test('reconciliation candidates exclude recent files and unrelated filenames', async () => {
  const root = await mkdtemp('work/file-store-');
  const store = privateFileStore(root);
  const file = await store.put(Buffer.from('old'));
  await store.put(Buffer.from('fresh'));
  await writeFile(join(root, 'unrelated.txt'), 'leave alone');
  const old = new Date(Date.now() - 48 * 60 * 60 * 1000);
  await utimes(join(root, file.storageKey + '.blob'), old, old);
  assert.deepEqual(await store.oldObjects(new Date(Date.now() - 24 * 60 * 60 * 1000)), [file.storageKey]);
});
