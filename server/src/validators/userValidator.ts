import { z } from "zod";

const profileText = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => !value.includes("\u0000"));

export const updateProfileSchema = z.strictObject({
  fullName: profileText(100).refine((value) => value.length >= 2).optional(),
  phoneNumber: z.string().trim().max(40)
    .transform((value) => value.replace(/[ .()-]/g, ""))
    .pipe(z.string().regex(/^\+?[0-9]{7,15}$/)).nullable().optional(),
  jobTitle: profileText(80).refine((value) => !/[\r\n]/.test(value)).nullable().optional(),
  bio: profileText(300).nullable().optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined));

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
  newPassword: z.string().min(8).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
}).strict();

export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;
