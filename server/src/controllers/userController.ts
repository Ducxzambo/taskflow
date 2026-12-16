import type { RequestHandler, Response } from "express";
import { clearSessionCookie } from "../middlewares/sessionCookie.js";
import { getProfile, updatePassword, updateProfile } from "../services/userService.js";
import { updatePasswordSchema, updateProfileSchema } from "../validators/userValidator.js";

function unauthorized(response: Response) {
  response.set("WWW-Authenticate", "Bearer");
  response.status(401).json({ success: false, message: "Authentication required" });
}

export const readProfile: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  const profile = userId === undefined ? null : await getProfile(userId);
  if (!profile) {
    unauthorized(response);
    return;
  }

  response.json({ success: true, message: "Profile retrieved", data: profile });
};

export const editProfile: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) {
    unauthorized(response);
    return;
  }

  const input = updateProfileSchema.safeParse(request.body);
  if (!input.success) {
    const fields = Object.keys(updateProfileSchema.shape).filter(field =>
      input.error.issues.some(issue => issue.path[0] === field)
    );
    response.status(400).json({
      success: false, message: "Invalid profile data",
      ...(fields.length ? { fields } : {}),
    });
    return;
  }

  const user = await updateProfile(userId, input.data);
  if (!user) {
    unauthorized(response);
    return;
  }

  response.json({ success: true, message: "Profile updated", data: user });
};

export const changePassword: RequestHandler = async (request, response) => {
  const auth = request.auth;
  if (!auth) {
    unauthorized(response);
    return;
  }

  const input = updatePasswordSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid password data" });
    return;
  }

  switch (await updatePassword(auth.userId, auth.sessionId, input.data)) {
    case "updated":
      clearSessionCookie(request, response);
      response.status(204).end();
      return;
    case "inactive":
      unauthorized(response);
      return;
    case "incorrect":
      response.status(400).json({ success: false, message: "Current password is incorrect" });
      return;
    case "unchanged":
      response.status(400).json({ success: false, message: "New password must be different" });
      return;
    case "conflict":
      response.status(409).json({ success: false, message: "Password was updated by another request" });
      return;
    case "password-unavailable":
      response.status(409).json({ success: false, code: "password-unavailable", message: "This account has no TaskFlow password" });
  }
};
