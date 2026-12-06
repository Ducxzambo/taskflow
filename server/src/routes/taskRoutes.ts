import { Router } from "express";
import { getProjectTask, listProjectTasks } from "../controllers/taskController.js";
import { authenticate } from "../middlewares/authMiddleware.js";

export const taskRoutes = Router();

taskRoutes.get("/projects/:projectId/tasks", authenticate, listProjectTasks);
taskRoutes.get("/projects/:projectId/tasks/:taskId", authenticate, getProjectTask);
