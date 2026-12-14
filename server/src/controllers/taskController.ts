import type { RequestHandler } from "express";
import { createProjectTask, findProjectTask, findProjectTasks, taskCreationOptions, findMyTasks, mutateProjectTask } from "../services/taskService.js";
import { createTaskBody, taskDetailParams, taskProjectParams, taskListQuery, updateTaskBody } from "../validators/taskValidator.js";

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

  const query = taskListQuery.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ success: false, message: "Invalid task filters" });
    return;
  }
  const tasks = await findProjectTasks(params.data.projectId, userId, query.data);
  if (tasks === null) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }

  response.json({ success: true, data: tasks });
};

export const listMyTasks: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) throw new Error("My Tasks requires authentication middleware");
  response.set("Cache-Control", "private, no-store");
  const query = taskListQuery.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ success: false, message: "Invalid task filters" });
    return;
  }
  response.json({ success: true, data: await findMyTasks(userId, query.data) });
};

export const changeProjectTask: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) throw new Error("Task writes require authentication middleware");
  response.set("Cache-Control", "private, no-store");
  const params = taskDetailParams.safeParse(request.params);
  const body = updateTaskBody.safeParse(request.body);
  if (!params.success || (request.method !== "DELETE" && !body.success)) {
    response.status(400).json({ success: false, message: "Invalid task data" });
    return;
  }
  const result = await mutateProjectTask(params.data.projectId, params.data.taskId, userId, request.method === "DELETE" ? null : body.data!);
  switch (result.kind) {
    case 'workflow':
      response.status(409).json({ success: false, message: 'Submit work and obtain project-owner approval before completing the task.' });
      return;
    case "missing":
      response.status(404).json({ success: false, message: "Task not found" });
      return;
    case "forbidden":
      response.status(403).json({ success: false, message: "Task action is not permitted" });
      return;
    case "invalidAssignee":
      response.status(400).json({ success: false, message: "Assignee must be an active project participant" });
      return;
    case "deleted":
      response.status(204).end();
      return;
    case "updated":
      response.json({ success: true, data: result.task });
  }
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
