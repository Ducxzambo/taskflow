import { Router } from "express";
import { deleteProjectForAdmin, getProjectForAdmin, listProjectsForAdmin } from "../controllers/adminProjectController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";

export const adminProjectRouter = Router();

adminProjectRouter.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});

adminProjectRouter.use(authenticate, requireAdmin);
adminProjectRouter.get("/", listProjectsForAdmin);
adminProjectRouter.get("/:id", getProjectForAdmin);
adminProjectRouter.delete("/:id", deleteProjectForAdmin);
