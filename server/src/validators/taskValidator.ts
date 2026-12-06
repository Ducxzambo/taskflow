import { z } from "zod";

const taskRouteId = z.string()
  .regex(/^[1-9][0-9]*$/)
  .transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const taskProjectParams = z.object({
  projectId: taskRouteId,
});

export const taskDetailParams = taskProjectParams.extend({ taskId: taskRouteId });
