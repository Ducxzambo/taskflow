import type { RequestHandler, Response } from "express";
import { listAdminUsers, updateAdminUser } from "../services/adminUserService.js";
import { adminUserIdSchema, adminUserRoleSchema, adminUserStatusSchema, listAdminUsersSchema } from "../validators/adminUserValidator.js";

const failures = {
  unauthenticated: { status: 401, message: "Authentication required" },
  forbidden: { status: 403, message: "Administrator access required" },
  missing: { status: 404, message: "User not found" },
  "self-lock": { status: 403, message: "Cannot lock your own administrator account" },
  "admin-lock": { status: 403, message: "Cannot lock another administrator account" },
  "self-demotion": { status: 403, message: "Cannot demote your own administrator account" },
  "admin-demotion": { status: 403, message: "Cannot demote another administrator account" },
  "locked-user-promotion": { status: 409, message: "Unlock the account before granting administrator access" },
  conflict: { status: 409, message: "Another administrator changed this data. Refresh and try again" },
} as const;

function sendFailure(response: Response, outcome: keyof typeof failures) {
  const { status, message } = failures[outcome];
  if (status === 401) response.set("WWW-Authenticate", "Bearer");
  response.status(status).json({ success: false, message, code: outcome });
}

export const getAdminUsers: RequestHandler = async (request, response) => {
  const actorId = request.auth?.userId;
  if (actorId === undefined) {
    sendFailure(response, "unauthenticated");
    return;
  }

  const input = listAdminUsersSchema.safeParse(request.query);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid user filters or page" });
    return;
  }

  const result = await listAdminUsers(actorId, input.data);
  if (result.outcome !== "listed") {
    sendFailure(response, result.outcome);
    return;
  }
  response.json({ success: true, data: result.data });
};

function updateUser(schema: typeof adminUserRoleSchema | typeof adminUserStatusSchema): RequestHandler {
  return async (request, response) => {
    const actorId = request.auth?.userId;
    if (actorId === undefined) {
      sendFailure(response, "unauthenticated");
      return;
    }

    const id = adminUserIdSchema.safeParse(request.params.id);
    const input = schema.safeParse(request.body);
    if (!id.success || !input.success) {
      response.status(400).json({ success: false, message: "Invalid user update" });
      return;
    }

    const result = await updateAdminUser(actorId, id.data, input.data);
    if (result.outcome !== "updated") {
      sendFailure(response, result.outcome);
      return;
    }
    response.json({ success: true, data: result.data });
  };
}

export const changeAdminUserStatus = updateUser(adminUserStatusSchema);
export const changeAdminUserRole = updateUser(adminUserRoleSchema);
