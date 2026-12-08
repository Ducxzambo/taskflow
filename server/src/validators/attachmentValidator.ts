import { z } from 'zod';
import { taskDetailParams, taskRouteId } from './taskValidator.js';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_TASK_ATTACHMENTS = 10;
export const attachmentTargetParams = taskDetailParams.extend({ submissionId: taskRouteId.optional() });
export const attachmentParams = attachmentTargetParams.extend({ attachmentId: taskRouteId });
export const attachmentUploadQuery = z.object({
  filename: z.string().trim().min(1).max(150)
    .refine(name => !/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name) && !/[. ]$/.test(name)),
}).strict();

const extensions: Record<string, string[]> = {
  'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/webp': ['webp'], 'application/pdf': ['pdf'],
};

// Signature checks reject mismatched/unsupported types. Files are always downloaded,
// never rendered inline; this is not a malware scanner or a full document decoder.
export function validAttachment(data: Buffer, filename: string, contentType: string) {
  if (!data.length || data.length > MAX_ATTACHMENT_BYTES || !supportedAttachmentType(contentType) || !extensions[contentType].includes(filename.split('.').pop()!.toLowerCase())) return false;
  switch (contentType) {
    case 'image/png': return data.length >= 24 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && data.toString('ascii', 12, 16) === 'IHDR';
    case 'image/jpeg': return data.length >= 4 && data[0] === 255 && data[1] === 216 && data[2] === 255;
    case 'image/webp': return data.length >= 16 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
    case 'application/pdf': return data.length >= 8 && data.toString('ascii', 0, 5) === '%PDF-';
    default: return false;
  }
}

export function supportedAttachmentType(contentType: string) { return Object.hasOwn(extensions, contentType); }
