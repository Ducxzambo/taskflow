import { z } from "zod";

const emailRequestSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
});

const actionTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const newPasswordSchema = z.string().min(8).refine(
  (value) => Buffer.byteLength(value, "utf8") <= 72,
  { message: "Password must not exceed 72 bytes" }
);

export const registerSchema = emailRequestSchema;
export const forgotPasswordSchema = emailRequestSchema;

export const verifyEmailSchema = z.strictObject({
  token: actionTokenSchema,
  fullName: z.string().trim().min(2).max(100).refine((name) => !name.includes("\u0000")),
  password: newPasswordSchema,
});

export const resetPasswordSchema = z.strictObject({
  token: actionTokenSchema,
  newPassword: newPasswordSchema,
});

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),

  password: z.string().min(1).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    { message: "Password must not exceed 72 bytes" }
  ),
}).strict();

export type LoginInput = z.infer<typeof loginSchema>;

export const authSessionIdSchema = z.uuid();
