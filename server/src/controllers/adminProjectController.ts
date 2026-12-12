import type { RequestHandler, Response } from "express";
import { getAdminProject, listAdminProjects } from "../services/adminProjectService.js";
import { adminProjectIdSchema, listAdminProjectsSchema } from "../validators/adminProjectValidator.js";

function denyAccess(response: Response, outcome: "unauthenticated" | "forbidden") {
  if (outcome === "unauthenticated") {
    response.set("WWW-Authenticate", "Bearer").status(401).json({ success: false, message: "Authentication required" });
    return;
  }
  response.status(403).json({ success: false, message: "Administrator access required" });
}

export const listProjectsForAdmin: RequestHandler = async (request, response) => {
  const input = listAdminProjectsSchema.safeParse(request.query);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid project search or page" });
    return;
  }

  const result = await listAdminProjects(request.auth?.userId, input.data);
  if (result.outcome !== "listed") {
    denyAccess(response, result.outcome);
    return;
  }
  response.json({ success: true, data: result.data });
};

export const getProjectForAdmin: RequestHandler = async (request, response) => {
  const id = adminProjectIdSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }

  const result = await getAdminProject(request.auth?.userId, id.data);
  if (result.outcome === "missing") {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  if (result.outcome !== "found") {
    denyAccess(response, result.outcome);
    return;
  }

  response.json({ success: true, data: result.data });
};
