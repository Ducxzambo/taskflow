import type { RequestHandler } from "express";
import { getProjectDashboard, getWorkspaceDashboard } from "../services/dashboardService.js";
import { idParam } from "../validators/projectValidator.js";

export const projectDashboard: RequestHandler = async (request, response) => {
  const projectId = idParam.safeParse(request.params.projectId);
  if (!projectId.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }
  const data = await getProjectDashboard(projectId.data, request.auth!.userId);
  if (!data) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  response.json({ success: true, data });
};

export const workspaceDashboard: RequestHandler = async (request, response) => {
  const data = await getWorkspaceDashboard(request.auth!.userId);
  response.json({ success: true, data });
};
