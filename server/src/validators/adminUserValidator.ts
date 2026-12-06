import { Role, UserStatus } from "@prisma/client";
import { z } from "zod";

const positiveInteger = z.string().regex(/^[1-9][0-9]*$/).transform(Number)
  .pipe(z.number().int().max(2_147_483_647));

export const adminUserIdSchema = positiveInteger;

export const listAdminUsersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(Role).optional(),
  status: z.enum(UserStatus).optional(),
  page: positiveInteger.pipe(z.number().max(100_000)).default(1),
}).strict();

export const adminUserStatusSchema = z.object({ status: z.enum(UserStatus) }).strict();
export const adminUserRoleSchema = z.object({ role: z.enum(Role) }).strict();

export type ListAdminUsersInput = z.infer<typeof listAdminUsersSchema>;
