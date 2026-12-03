import { z } from "zod";

export const taskProjectParams = z.object({
  projectId: z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().max(2_147_483_647)),
});
