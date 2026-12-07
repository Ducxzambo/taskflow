import type { RequestHandler } from "express";
import { createProject, deleteProject, getProject, listProjects, updateProject } from "../services/projectService.js";
import { createProjectInput, idParam, projectListQuery, updateProjectInput } from "../validators/projectValidator.js";

export const list: RequestHandler = async (request, response) => {
  const query = projectListQuery.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ success: false, message: "Invalid project filters" });
    return;
  }
  const data = await listProjects(request.auth!.userId, query.data);
  response.json({ success: true, data });
};

export const detail: RequestHandler = async (request, response) => {
  const id = idParam.safeParse(request.params.projectId);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }
  const data = await getProject(id.data, request.auth!.userId);
  if (!data) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  response.json({ success: true, data });
};

export const create: RequestHandler = async (request, response) => {
  const input = createProjectInput.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, message: "Enter a valid project name, description and status" });
    return;
  }
  const data = await createProject(request.auth!.userId, input.data);
  response.status(201).json({ success: true, data });
};

export const update: RequestHandler = async (request, response) => {
  const id = idParam.safeParse(request.params.projectId);
  const input = updateProjectInput.safeParse(request.body);
  if (!id.success || !input.success) {
    response.status(400).json({ success: false, message: "Invalid project ID or details" });
    return;
  }
  const data = await updateProject(id.data, request.auth!.userId, input.data);
  response.json({ success: true, data });
};

export const remove: RequestHandler = async (request, response) => {
  const id = idParam.safeParse(request.params.projectId);
  if (!id.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }
  const removed = await deleteProject(id.data, request.auth!.userId);
  if (!removed) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  response.status(204).end();
};
