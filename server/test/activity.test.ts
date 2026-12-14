import test from 'node:test';
import assert from 'node:assert/strict';
import { previewText } from '../src/services/taskEventService.js';
import { activityDetails, activityQuery } from '../src/validators/activityValidator.js';

test('activity previews bound Unicode characters without splitting emoji', () => {
  const preview = previewText('🙂'.repeat(201));
  assert.equal(Array.from(preview.excerpt).length, 200);
  assert.equal(preview.length, 201); assert(preview.truncated);
  assert(activityDetails.safeParse({ changes: [{ field: 'description', before: null, after: preview }] }).success);
});
test('activity validation rejects unsupported filters, reversed dates and accidental storage metadata', () => {
  for (const input of [{ actorId: '0' }, { category: 'downloads' }, { from: 'bad' }, { from: '2030-01-01T00:00:00Z', to: '2020-01-01T00:00:00Z' }]) assert(!activityQuery.safeParse(input).success);
  assert(!activityDetails.safeParse({ changes: [], file: { id: 1, filename: 'a.pdf', contentType: 'application/pdf', size: 100, storageKey: 'private' } }).success);
});
