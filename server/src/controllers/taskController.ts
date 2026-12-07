import type { RequestHandler } from "express";
import { createProjectTask, findProjectTask, findProjectTasks, taskCreationOptions } from "../services/taskService.js";
import { createTaskBody, taskDetailParams, taskProjectParams } from "../validators/taskValidator.js";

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

export const getTaskCreationOptions: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) throw new Error("Task creation requires authentication middleware");
  response.set("Cache-Control", "private, no-store");
  const params = taskProjectParams.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }
  const options = await taskCreationOptions(params.data.projectId, userId);
  if (!options) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  response.json({ success: true, data: options });
};

export const postProjectTask: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) throw new Error("Task creation requires authentication middleware");
  response.set("Cache-Control", "private, no-store");
  const params = taskProjectParams.safeParse(request.params);
  const body = createTaskBody.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ success: false, message: "Invalid task data" });
    return;
  }
  const result = await createProjectTask(params.data.projectId, userId, body.data);
  switch (result.kind) {
    case "missing":
      response.status(404).json({ success: false, message: "Project not found" });
      return;
    case "forbidden":
      response.status(403).json({ success: false, message: "Only the project owner can create tasks" });
      return;
    case "invalidAssignee":
      response.status(400).json({ success: false, message: "Assignee must be an active project participant" });
      return;
    case "created":
      response.location(`/api/projects/${params.data.projectId}/tasks/${result.task.id}`);
      response.status(201).json({ success: true, data: result.task });
  }
};
