import express, { type ErrorRequestHandler } from "express";
import { changePassword, editProfile, readProfile } from "../controllers/userController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { createAuthRateLimit } from "../middlewares/authRateLimit.js";

export const userRouter = express.Router();

const parseJson = express.json({ limit: "16kb" });
const passwordRateLimit = createAuthRateLimit({ maxRequests: 5, windowMs: 15 * 60_000 });

userRouter.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});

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

userRouter.get("/me", authenticate, readProfile);
userRouter.patch("/me", authenticate, parseJson, handleJsonError, editProfile);
userRouter.patch("/me/password", authenticate, passwordRateLimit, parseJson, handleJsonError, changePassword);
