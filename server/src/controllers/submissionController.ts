import type { RequestHandler } from 'express';
import { taskDetailParams } from '../validators/taskValidator.js';
import { submissionBody, submissionParams, submissionReview } from '../validators/submissionValidator.js';
import { feedQuery } from '../validators/collaborationValidator.js';
import { changeSubmission, listSubmissions } from '../services/submissionService.js';

export const getSubmissions: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const params = taskDetailParams.safeParse(request.params);
  const query = feedQuery.safeParse(request.query);
  if (!params.success || !query.success) { response.status(400).json({ success: false, message: 'Invalid submission query' }); return; }
  const result = await listSubmissions(params.data.projectId, params.data.taskId, request.auth!.userId, query.data);
  if (!result) response.status(404).json({ success: false, message: 'Task not found' });
  else response.json({ success: true, data: result });
};

export const writeSubmission: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const creating = request.method === 'POST' && request.params.submissionId === undefined;
  const action = creating ? 'create' : request.method === 'PATCH' ? 'edit' : request.path.replace(/\/$/, '').endsWith('/review') ? 'review' : 'submit';
  const params = (creating ? taskDetailParams : submissionParams).safeParse(request.params);
  const body = action === 'review' ? submissionReview.safeParse(request.body) : submissionBody.safeParse(request.body);
  if (!params.success || (action !== 'submit' && !body.success)) { response.status(400).json({ success: false, message: 'Invalid submission. Text is limited to 2000 characters; requested changes require a note.' }); return; }
  const id = creating ? undefined : submissionParams.parse(request.params).submissionId;
  const command = action === 'review' ? { action: 'review' as const, ...submissionReview.parse(request.body) } : action === 'submit' ? { action: 'submit' as const } : { action: creating ? 'create' as const : 'edit' as const, ...submissionBody.parse(request.body) };
  const result = await changeSubmission(params.data.projectId, params.data.taskId, request.auth!.userId, command, id);
  switch (result.kind) {
    case 'missing': response.status(404).json({ success: false, message: 'Task or submission not found' }); return;
    case 'forbidden': response.status(403).json({ success: false, message: 'Submission action is not permitted' }); return;
    case 'conflict': response.status(409).json({ success: false, message: 'Submission or task changed. Reload before continuing.' }); return;
    case 'empty': response.status(400).json({ success: false, message: 'Provide submission text or at least one file before submitting.' }); return;
    default: response.status(result.kind === 'created' ? 201 : 200).json({ success: true, data: result.submission });
  }
};
