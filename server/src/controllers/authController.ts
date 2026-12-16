import type { RequestHandler, Response } from "express";
import { setTimeout as wait } from "node:timers/promises";
import {
  authSessionIdSchema,
  forgotPasswordSchema,
  registerSchema,
  loginSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../validators/authValidator.js";
import {
  getCurrentUser,
  loginUser,
  InvalidCredentialsError,
} from "../services/authService.js";
import { listActiveSessions, revokeAllOwnedSessions, revokeSession } from "../services/authSessionService.js";
import { requestEmailVerification, verifyRegistration } from "../services/emailVerificationService.js";
import { requestPasswordReset, resetPassword } from "../services/passwordRecoveryService.js";
import { clearSessionCookie, setSessionCookie } from "../middlewares/sessionCookie.js";

function unauthorized(response: Response) {
  response.set("WWW-Authenticate", "Bearer");
  response.status(401).json({ success: false, message: "Authentication required" });
}

function requestVerification(resend: boolean): RequestHandler {
  return async (request, response) => {
    const result = registerSchema.safeParse(request.body);
    if (!result.success) {
      response.status(400).json({ success: false, message: "Invalid registration data" });
      return;
    }

    // Do not expose eligibility through the delivery result or normal DB timing.
    await Promise.all([requestEmailVerification(result.data.email, resend), wait(200)]);
    response.status(202).json({ success: true, message: "Verification request accepted" });
  };
}

export const register = requestVerification(false);
export const resendVerification = requestVerification(true);

export const confirmVerification: RequestHandler = async (request, response) => {
  const input = verifyEmailSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, code: "verification-invalid", message: "Invalid verification data" });
    return;
  }
  switch (await verifyRegistration(input.data)) {
    case "verified":
      response.status(204).end();
      return;
    case "used":
      response.status(409).json({ success: false, code: "verification-used", message: "Verification link already used" });
      return;
    case "expired":
      response.status(410).json({ success: false, code: "verification-expired", message: "Verification link expired" });
      return;
    case "invalid":
      response.status(400).json({ success: false, code: "verification-invalid", message: "Invalid verification link" });
  }
};

export const forgotPassword: RequestHandler = async (request, response) => {
  const result = forgotPasswordSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({ success: false, message: "Invalid password recovery request" });
    return;
  }
  await Promise.all([requestPasswordReset(result.data.email), wait(200)]);
  response.status(202).json({ success: true, message: "Password recovery request accepted" });
};

export const confirmPasswordReset: RequestHandler = async (request, response) => {
  const input = resetPasswordSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid password reset data" });
    return;
  }
  switch (await resetPassword(input.data)) {
    case "reset":
      response.status(204).end();
      return;
    case "used":
      response.status(409).json({ success: false, code: "reset-used", message: "Password reset link already used" });
      return;
    case "expired":
      response.status(410).json({ success: false, code: "reset-expired", message: "Password reset link expired" });
      return;
    case "invalid":
      response.status(400).json({ success: false, code: "reset-invalid", message: "Invalid password reset link" });
  }
};

export const login: RequestHandler = async (
  request,
  response,
  next
) => {
  const result = loginSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json({
      success: false,
      message: "Invalid login data",
    });
    return;
  }

  try {
    const { token, user, expiresAt } = await loginUser(result.data);
    setSessionCookie(response, token, expiresAt);

    response.status(200).json({
      success: true,
      message: "Login successful",
      data: { user, expiresAt },
    });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      response.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    next(error);
  }
};

export const getMe: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  const user = userId === undefined ? null : await getCurrentUser(userId);

  if (!user) {
    unauthorized(response);
    return;
  }

  response.status(200).json({
    success: true,
    message: "Current user retrieved",
    data: user,
    expiresAt: request.auth?.expiresAt,
  });
};

export const logout: RequestHandler = async (request, response) => {
  if (!request.auth) return unauthorized(response);
  await revokeSession(request.auth.userId, request.auth.sessionId);
  clearSessionCookie(request, response);
  response.status(204).end();
};

export const getSessions: RequestHandler = async (request, response) => {
  if (!request.auth) return unauthorized(response);
  const sessions = await listActiveSessions(request.auth.userId, request.auth.sessionId);
  response.json({ success: true, data: sessions });
};

export const deleteSession: RequestHandler = async (request, response) => {
  if (!request.auth) return unauthorized(response);
  const id = authSessionIdSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid session ID" });
    return;
  }
  if (!await revokeSession(request.auth.userId, id.data)) {
    response.status(404).json({ success: false, message: "Session not found" });
    return;
  }
  if (id.data === request.auth.sessionId) clearSessionCookie(request, response);
  response.status(204).end();
};

export const deleteSessions: RequestHandler = async (request, response) => {
  if (!request.auth) return unauthorized(response);
  if (!await revokeAllOwnedSessions(request.auth.userId, request.auth.sessionId)) return unauthorized(response);
  clearSessionCookie(request, response);
  response.status(204).end();
};
