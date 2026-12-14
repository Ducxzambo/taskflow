import type { RequestHandler } from 'express';
import { commentBody, commentParams, feedQuery, notificationParams, notificationQuery } from '../validators/collaborationValidator.js';
import { taskDetailParams } from '../validators/taskValidator.js';
import { listNotifications, markNotificationRead, readTaskFeed, writeComment } from '../services/collaborationService.js';
import { readTaskActivity } from '../services/activityService.js';
import { activityQuery } from '../validators/activityValidator.js';

export const getTaskFeed: RequestHandler = async (request, response) => {
  const params = taskDetailParams.safeParse(request.params);
  const activity = request.path.replace(/\/$/, '').endsWith('/activity');
  const query = (activity ? activityQuery : feedQuery).safeParse(request.query);
  response.set('Cache-Control', 'private, no-store');
  if (!params.success || !query.success) {
    response.status(400).json({ success: false, message: 'Invalid task feed request' });
    return;
  }
  const data = await (activity ? readTaskActivity : readTaskFeed)(params.data.projectId, params.data.taskId, request.auth!.userId, query.data);
  if (!data) {
    response.status(404).json({ success: false, message: 'Task not found' });
    return;
  }
  response.json({ success: true, data });
};

export const changeComment: RequestHandler = async (request, response) => {
  const creating = request.method === 'POST';
  const params = (creating ? taskDetailParams : commentParams).safeParse(request.params);
  const body = commentBody.safeParse(request.body);
  response.set('Cache-Control', 'private, no-store');
  if (!params.success || (request.method !== 'DELETE' && !body.success)) {
    response.status(400).json({ success: false, message: 'Comment must contain 1 to 2000 characters' });
    return;
  }
  const commentId = creating ? undefined : commentParams.parse(request.params).commentId;
  const result = await writeComment(params.data.projectId, params.data.taskId, request.auth!.userId, request.method === 'DELETE' ? null : body.data!.body, commentId);
  switch (result.kind) {
    case 'missing':
      response.status(404).json({ success: false, message: 'Task or comment not found' });
      return;
    case 'forbidden':
      response.status(403).json({ success: false, message: 'Only the comment author can change it' });
      return;
    case 'deleted':
      response.status(204).end();
      return;
    case 'created':
      response.status(201).json({ success: true, data: result.comment });
      return;
    case 'updated':
      response.json({ success: true, data: result.comment });
  }
};

export const getNotifications: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const query = notificationQuery.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ success: false, message: 'Invalid notification query' });
    return;
  }
  response.json({ success: true, data: await listNotifications(request.auth!.userId, query.data) });
};

export const readNotification: RequestHandler = async (request, response) => {
  response.set('Cache-Control', 'private, no-store');
  const params = notificationParams.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ success: false, message: 'Invalid notification ID' });
    return;
  }
  const result = await markNotificationRead(request.auth!.userId, params.data.notificationId);
  if (!result.count) {
    response.status(404).json({ success: false, message: 'Notification not found' });
    return;
  }
  response.status(204).end();
};
