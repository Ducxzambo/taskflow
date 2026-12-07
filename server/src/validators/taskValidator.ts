import { z } from "zod";

const taskRouteId = z.string()
  .regex(/^[1-9][0-9]*$/)
  .transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const taskProjectParams = z.object({
  projectId: taskRouteId,
});

export const taskDetailParams = taskProjectParams.extend({ taskId: taskRouteId });

export const createTaskBody = z.strictObject({
  title: z.string().trim().min(1).max(150),
  description: z.string().max(2_000).nullable().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  deadline: z.iso.datetime({ offset: true }).nullable().optional(),
  assigneeId: z.number().int().positive().max(2_147_483_647).nullable().optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskBody>;
