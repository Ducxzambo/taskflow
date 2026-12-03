import { ProjectStatus } from "@prisma/client";
import { z } from "zod";

export const idParam = z.string().regex(/^[1-9][0-9]*$/).transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const createProjectInput = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(ProjectStatus).optional(),
});

export const updateProjectInput = createProjectInput.partial()
  .refine((value) => Object.keys(value).length > 0);

export const projectListQuery = z.strictObject({
  search: z.string().trim().max(100).optional(),
  status: z.enum(ProjectStatus).optional(),
  sort: z.enum(["createdAt", "name"]).default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
});
