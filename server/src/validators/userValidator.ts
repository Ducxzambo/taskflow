import { z } from "zod";

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
}).strict();

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
  newPassword: z.string().min(8).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
}).strict();

export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;
