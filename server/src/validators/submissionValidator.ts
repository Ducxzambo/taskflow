import { z } from 'zod';
import { taskDetailParams, taskRouteId } from './taskValidator.js';
export const submissionParams = taskDetailParams.extend({ submissionId: taskRouteId });
export const submissionBody = z.strictObject({ body: z.string().trim().max(2000) });
export const submissionReview = z.strictObject({
  decision: z.enum(['ACCEPTED', 'CHANGES_REQUESTED']),
  note: z.string().trim().max(2000).default(''),
}).refine(input => input.decision !== 'CHANGES_REQUESTED' || input.note.length > 0, 'Explain the requested changes');
