import type { RequestHandler } from "express";
import { deleteAdminProject, getAdminProject, listAdminProjects } from "../services/adminProjectService.js";
import { adminProjectIdSchema, listAdminProjectsSchema } from "../validators/adminProjectValidator.js";

export const listProjectsForAdmin: RequestHandler = async (request, response) => {
  const input = listAdminProjectsSchema.safeParse(request.query);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Invalid project search or page" });
    return;
  }

  const projects = await listAdminProjects(input.data);
  response.json({ success: true, data: projects });
};

export const getProjectForAdmin: RequestHandler = async (request, response) => {
  const id = adminProjectIdSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }

  const project = await getAdminProject(id.data);
  if (!project) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }

  response.json({ success: true, data: project });
};

export const deleteProjectForAdmin: RequestHandler = async (request, response) => {
  const id = adminProjectIdSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }

  const actorId = request.auth?.userId;
  const outcome = actorId === undefined ? "unauthenticated" : await deleteAdminProject(actorId, id.data);
  switch (outcome) {
    case "deleted":
      response.status(204).end();
      return;
    case "unauthenticated":
      response.set("WWW-Authenticate", "Bearer").status(401).json({ success: false, message: "Authentication required" });
      return;
    case "forbidden":
      response.status(403).json({ success: false, message: "Administrator access required" });
      return;
    case "missing":
      response.status(404).json({ success: false, message: "Project not found" });
      return;
    case "unsafe-dependencies":
      console.error("Admin project deletion blocked because database dependencies differ from the approved schema");
      response.status(409).json({ success: false, message: "Project deletion is blocked by database dependencies" });
      return;
    case "conflict":
      response.status(409).json({ success: false, message: "Project deletion conflict" });
      return;
  }
};
