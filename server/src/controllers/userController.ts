import type { RequestHandler, Response } from "express";
import { updatePassword, updateProfile } from "../services/userService.js";
import { updatePasswordSchema, updateProfileSchema } from "../validators/userValidator.js";

function unauthorized(response: Response) {
  response.set("WWW-Authenticate", "Bearer");
  response.status(401).json({ success: false, message: "Authentication required" });
}

export const editProfile: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) {
    unauthorized(response);
    return;
  }

  const input = updateProfileSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid profile data" });
    return;
  }

  const user = await updateProfile(userId, input.data.fullName);
  if (!user) {
    unauthorized(response);
    return;
  }

  response.json({ success: true, message: "Profile updated", data: user });
};

export const changePassword: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) {
    unauthorized(response);
    return;
  }

  const input = updatePasswordSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid password data" });
    return;
  }

  switch (await updatePassword(userId, input.data)) {
    case "updated":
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
  }
};
