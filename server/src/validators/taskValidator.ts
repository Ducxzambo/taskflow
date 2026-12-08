import { z } from "zod";

export const taskRouteId = z.string()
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

export const updateTaskBody = createTaskBody.partial().extend({
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]).optional(),
}).refine((body) => Object.keys(body).length > 0, "Provide at least one task field");

export const taskListQuery = z.strictObject({
  search: z.string().trim().max(150).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  assigneeId: z.union([z.literal("unassigned"), taskRouteId]).optional(),
  sort: z.enum(["id", "deadline", "createdAt"]).default("id"),
  direction: z.enum(["asc", "desc"]).default("asc"),
});

export type TaskListQuery = z.infer<typeof taskListQuery>;
export type UpdateTaskInput = z.infer<typeof updateTaskBody>;
