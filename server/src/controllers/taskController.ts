import type { RequestHandler } from "express";
import { findProjectTask, findProjectTasks } from "../services/taskService.js";
import { taskDetailParams, taskProjectParams } from "../validators/taskValidator.js";

export const listProjectTasks: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) {
    throw new Error("Project task list requires authentication middleware");
  }

  response.set("Cache-Control", "private, no-store");

  const params = taskProjectParams.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }

  const tasks = await findProjectTasks(params.data.projectId, userId);
  if (tasks === null) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }

  response.json({ success: true, data: tasks });
};

export const getProjectTask: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) {
    throw new Error("Task details require authentication middleware");
  }

  response.set("Cache-Control", "private, no-store");

  const params = taskDetailParams.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ success: false, message: "Invalid project or task ID" });
    return;
  }

  const task = await findProjectTask(params.data.projectId, params.data.taskId, userId);
  if (task === null) {
    response.status(404).json({ success: false, message: "Task not found" });
    return;
  }

  response.json({ success: true, data: task });
};
