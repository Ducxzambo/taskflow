import express, { type ErrorRequestHandler } from "express";
import { getMe, register, login, logout } from "../controllers/authController.js";
import { authenticate } from "../middlewares/authMiddleware.js";

export const authRouter = express.Router();

const handleJsonError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next
) => {
  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "entity.parse.failed") {
      response.status(400).json({
        success: false,
        message: "Invalid JSON format",
      });
      return;
    }

    if (error.type === "entity.too.large") {
      response.status(413).json({
        success: false,
        message: "Request body too large",
      });
      return;
    }
  }

  next(error);
};

authRouter.post(
  "/register",
  express.json({ limit: "16kb" }),
  handleJsonError,
  register
);
authRouter.post(
  "/login",
  express.json({ limit: "16kb" }),
  handleJsonError,
  login
);

authRouter.get("/me", authenticate, getMe);
authRouter.post("/logout", authenticate, logout);
