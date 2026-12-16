import { createHash } from 'node:crypto';

export const fileDigest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
export class FileUnavailableError extends Error {}

export const storageKeyPattern = /^(?:[a-f0-9-]{36}|legacy-[1-9][0-9]*)$/;

export function objectName(key: string) {
  if (!storageKeyPattern.test(key)) throw new Error('Invalid storage key');
  return key + '.blob';
}
