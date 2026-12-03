import { Router } from "express";
import { listProjectTasks } from "../controllers/taskController.js";
import { authenticate } from "../middlewares/authMiddleware.js";

export const taskRoutes = Router();

taskRoutes.get("/projects/:projectId/tasks", authenticate, listProjectTasks);
