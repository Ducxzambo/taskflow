import test from 'node:test';
import assert from 'node:assert/strict';
import { attachmentUploadQuery, validAttachment } from '../src/validators/attachmentValidator.js';

test('attachment names reject path and header injection while allowing Unicode', () => {
  for (const filename of ['../a.pdf', 'a\\b.png', 'a\r\nb.pdf', 'a.pdf.', 'a\u202epdf.exe', '']) {
    assert.equal(attachmentUploadQuery.safeParse({ filename }).success, false, filename);
  }
  assert.equal(attachmentUploadQuery.parse({ filename: ' tài liệu.pdf ' }).filename, 'tài liệu.pdf');
  assert.equal(attachmentUploadQuery.safeParse({ filename: 'a.pdf', uploaderId: 1 }).success, false);
});

test('attachment validation checks declared type, extension, signature and size', () => {
  const pdf = Buffer.from('%PDF-1.7\n%%EOF');
  assert(validAttachment(pdf, 'report.PDF', 'application/pdf'));
  assert(!validAttachment(pdf, 'report.png', 'image/png'));
  assert(!validAttachment(pdf, 'report.pdf', 'constructor'));
  assert(!validAttachment(pdf, 'report.html', 'application/pdf'));
  assert(!validAttachment(Buffer.from('<script>'), 'report.pdf', 'application/pdf'));
  assert(!validAttachment(Buffer.alloc(0), 'report.pdf', 'application/pdf'));
  assert(!validAttachment(Buffer.alloc(5 * 1024 * 1024 + 1), 'report.pdf', 'application/pdf'));
});
