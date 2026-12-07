import { z } from "zod";

const positiveInteger = z.string().regex(/^[1-9][0-9]*$/).transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const adminProjectIdSchema = positiveInteger;

export const listAdminProjectsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: positiveInteger.pipe(z.number().max(100_000)).default(1),
}).strict();

export type ListAdminProjectsInput = z.infer<typeof listAdminProjectsSchema>;
