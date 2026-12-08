import type { RequestHandler } from 'express';
import { attachmentParams, attachmentUploadQuery, supportedAttachmentType, validAttachment } from '../validators/attachmentValidator.js';
import { taskDetailParams } from '../validators/taskValidator.js';
import { canAccessAttachmentTask, downloadAttachment, listAttachments, removeAttachment, uploadAttachment } from '../services/attachmentService.js';

export const checkAttachmentUpload: RequestHandler = async (request, response, next) => {
  response.set('Cache-Control', 'private, no-store');
  const params = taskDetailParams.safeParse(request.params);
  const query = attachmentUploadQuery.safeParse(request.query);
  if (!params.success || !query.success) {
    response.status(400).json({ success: false, message: 'Invalid attachment request or filename' }); return;
  }
  if (!await canAccessAttachmentTask(params.data.projectId, params.data.taskId, request.auth!.userId)) {
    response.status(404).json({ success: false, message: 'Task not found' }); return;
  }
  if (!supportedAttachmentType(request.get('Content-Type') ?? '')) {
    response.status(415).json({ success: false, message: 'Use PNG, JPEG, WebP or PDF' }); return;
  }
  next();
};

export const postAttachment: RequestHandler = async (request, response) => {
  const { projectId, taskId } = taskDetailParams.parse(request.params);
  const { filename } = attachmentUploadQuery.parse(request.query);
  const contentType = request.get('Content-Type')!;
  if (!Buffer.isBuffer(request.body) || !validAttachment(request.body, filename, contentType)) {
    response.status(400).json({ success: false, message: 'File contents, extension and type must match. Maximum size is 5 MB.' }); return;
  }
  const result = await uploadAttachment(projectId, taskId, request.auth!.userId, filename, contentType, request.body);
  if (result.kind === 'missing') response.status(404).json({ success: false, message: 'Task not found' });
  else if (result.kind === 'limit') response.status(409).json({ success: false, message: 'Maximum 10 attachments per task. Delete a file before uploading another.' });
  else response.status(201).json({ success: true, data: result.attachment });
};

export const getAttachments: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const params = taskDetailParams.safeParse(request.params);
  if (!params.success) { response.status(400).json({ success: false, message: 'Invalid task ID' }); return; }
  const data = await listAttachments(params.data.projectId, params.data.taskId, request.auth!.userId);
  if (!data) { response.status(404).json({ success: false, message: 'Task not found' }); return; }
  response.json({ success: true, data });
};

export const getAttachment: RequestHandler = async (request, response) => {
  response.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const params = attachmentParams.safeParse(request.params);
  if (!params.success) { response.status(400).json({ success: false, message: 'Invalid attachment ID' }); return; }
  const { projectId, taskId, attachmentId } = params.data;
  const file = await downloadAttachment(projectId, taskId, attachmentId, request.auth!.userId);
  if (!file) { response.status(404).json({ success: false, message: 'Attachment not found' }); return; }
  const encodedName = encodeURIComponent(file.filename).replace(/['()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
  response.set({ 'Content-Type': file.contentType, 'Content-Length': String(file.size), 'Content-Disposition': `attachment; filename="download"; filename*=UTF-8''${encodedName}` });
  response.end(Buffer.from(file.data));
};

export const deleteAttachment: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const params = attachmentParams.safeParse(request.params);
  if (!params.success) { response.status(400).json({ success: false, message: 'Invalid attachment ID' }); return; }
  const { projectId, taskId, attachmentId } = params.data;
  const result = await removeAttachment(projectId, taskId, attachmentId, request.auth!.userId);
  if (result === 'missing') response.status(404).json({ success: false, message: 'Attachment not found' });
  else if (result === 'forbidden') response.status(403).json({ success: false, message: 'Only the uploader or project owner can delete this attachment' });
  else response.status(204).end();
};
