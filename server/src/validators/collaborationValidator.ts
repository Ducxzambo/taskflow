import { z } from 'zod';
import { taskDetailParams, taskRouteId } from './taskValidator.js';

export const commentBody = z.strictObject({ body: z.string().trim().min(1).max(2000) });
export const commentParams = taskDetailParams.extend({ commentId: taskRouteId });
export const notificationParams = z.object({ notificationId: taskRouteId });
export const feedQuery = z.strictObject({
  cursor: taskRouteId.optional(),
  limit: z.string().regex(/^[1-9][0-9]*$/).transform(Number).pipe(z.number().int().max(50)).default(20),
});
export type FeedQuery = z.infer<typeof feedQuery>;
export const notificationQuery = feedQuery.extend({ unread: z.enum(['true', 'false']).default('false') });
export type NotificationQuery = z.infer<typeof notificationQuery>;
