import express, { type ErrorRequestHandler } from "express";
import { changeAdminUserRole, changeAdminUserStatus, getAdminUsers } from "../controllers/adminUserController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";

export const adminUserRouter = express.Router();
const parseJson = express.json({ limit: "16kb" });

adminUserRouter.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});
adminUserRouter.use(authenticate, requireAdmin);

const handleJsonError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  const type = typeof error === "object" && error !== null && "type" in error ? error.type : undefined;
  switch (type) {
    case "entity.parse.failed":
      response.status(400).json({ success: false, message: "Invalid JSON format" });
      return;
    case "entity.too.large":
      response.status(413).json({ success: false, message: "Request body too large" });
      return;
    case "charset.unsupported":
    case "encoding.unsupported":
      response.status(415).json({ success: false, message: "Unsupported request charset or encoding" });
      return;
    default:
      next(error);
  }
};

adminUserRouter.get("/", getAdminUsers);
adminUserRouter.patch("/:id/status", parseJson, handleJsonError, changeAdminUserStatus);
adminUserRouter.patch("/:id/role", parseJson, handleJsonError, changeAdminUserRole);
