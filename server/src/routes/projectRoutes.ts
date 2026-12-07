import { Prisma } from "@prisma/client";
import { json, Router, type ErrorRequestHandler } from "express";
import { projectDashboard } from "../controllers/dashboardController.js";
import { addProjectMember, listProjectMembers, removeProjectMember } from "../controllers/memberController.js";
import { create, detail, list, remove, update } from "../controllers/projectController.js";
import { authenticate } from "../middlewares/authMiddleware.js";

export const projectRoutes = Router();
export const projectJson = json({ limit: "32kb" });

projectRoutes.get("/", authenticate, list);
projectRoutes.post("/", authenticate, projectJson, create);
projectRoutes.get("/:projectId", authenticate, detail);
projectRoutes.put("/:projectId", authenticate, projectJson, update);
projectRoutes.delete("/:projectId", authenticate, remove);
projectRoutes.get("/:projectId/members", authenticate, listProjectMembers);
projectRoutes.post("/:projectId/members", authenticate, projectJson, addProjectMember);
projectRoutes.delete("/:projectId/members/:userId", authenticate, removeProjectMember);
projectRoutes.get("/:projectId/dashboard", authenticate, projectDashboard);

export const projectErrors: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  if (error && typeof error === "object" && "type" in error) {
    if (error.type === "entity.parse.failed") {
      response.status(400).json({ success: false, message: "Invalid JSON body" });
      return;
    }
    if (error.type === "entity.too.large") {
      response.status(413).json({ success: false, message: "Request body is too large" });
      return;
    }
  }
  next(error);
};
