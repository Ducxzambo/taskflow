import { z } from 'zod';
import { feedQuery } from './collaborationValidator.js';
import { taskRouteId } from './taskValidator.js';

export const activityTypes = ['TASK_CREATED', 'TASK_UPDATED', 'COMMENT_CREATED', 'COMMENT_UPDATED', 'COMMENT_DELETED', 'ATTACHMENT_ADDED', 'ATTACHMENT_DELETED', 'SUBMISSION_SUBMITTED', 'SUBMISSION_ACCEPTED', 'SUBMISSION_CHANGES_REQUESTED', 'SUBMISSION_SUPERSEDED'] as const;
export const activityGroups = {
  task: ['TASK_CREATED', 'TASK_UPDATED', 'SUBMISSION_SUPERSEDED'],
  comments: ['COMMENT_CREATED', 'COMMENT_UPDATED', 'COMMENT_DELETED'],
  files: ['ATTACHMENT_ADDED', 'ATTACHMENT_DELETED'],
  submissions: ['SUBMISSION_SUBMITTED', 'SUBMISSION_ACCEPTED', 'SUBMISSION_CHANGES_REQUESTED', 'SUBMISSION_SUPERSEDED'],
} satisfies Record<string, string[]>;
export const activityQuery = feedQuery.extend({
  category: z.enum(['task', 'comments', 'files', 'submissions']).optional(),
  actorId: taskRouteId.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
}).refine(query => !query.from || !query.to || new Date(query.from) < new Date(query.to), 'Invalid activity date range');
export type ActivityQuery = z.infer<typeof activityQuery>;
export const personSnapshot = z.strictObject({ id: z.number().int(), fullName: z.string() });
const textSnapshot = z.strictObject({ excerpt: z.string().max(400), length: z.number().int().nonnegative(), truncated: z.boolean() });
const value = z.union([z.string(), z.null(), personSnapshot, textSnapshot]);
export const fileSnapshot = z.strictObject({ id: z.number().int(), filename: z.string(), contentType: z.string(), size: z.number().int().nonnegative() });
export const activityDetails = z.strictObject({
  changes: z.array(z.strictObject({ field: z.string(), before: value, after: value })).default([]),
  reason: z.enum(['ASSIGNMENT_CHANGED', 'MEMBERSHIP_REMOVED']).optional(),
  commentId: z.number().int().optional(),
  file: fileSnapshot.optional(),
  submission: z.strictObject({ id: z.number().int(), version: z.number().int(), body: textSnapshot.optional(), note: textSnapshot.optional(), files: z.array(fileSnapshot).max(10).optional() }).optional(),
  superseded: z.array(z.strictObject({ id: z.number().int(), version: z.number().int() })).optional(),
});
export type ActivityDetails = z.infer<typeof activityDetails>;
