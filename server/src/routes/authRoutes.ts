import express, { type ErrorRequestHandler } from "express";
import { confirmPasswordReset, confirmVerification, deleteSession, deleteSessions, forgotPassword, getMe, getSessions, register, resendVerification, login, logout } from "../controllers/authController.js";
import { beginGoogleSignIn, completeGoogleSignIn } from "../controllers/googleAuthController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { createAuthRateLimit } from "../middlewares/authRateLimit.js";

export const authRouter = express.Router();

const registerRateLimit = createAuthRateLimit({ maxRequests: 10, windowMs: 15 * 60_000 });
const resendVerificationLimit = createAuthRateLimit({ maxRequests: 5, windowMs: 15 * 60_000 });
const confirmVerificationLimit = createAuthRateLimit({ maxRequests: 15, windowMs: 15 * 60_000 });
const forgotPasswordLimit = createAuthRateLimit({ maxRequests: 10, windowMs: 15 * 60_000 });
const resetPasswordLimit = createAuthRateLimit({ maxRequests: 15, windowMs: 15 * 60_000 });
const loginRateLimit = createAuthRateLimit({ maxRequests: 10, windowMs: 5 * 60_000 });
const googleStartRateLimit = createAuthRateLimit({ maxRequests: 15, windowMs: 5 * 60_000 });
const googleCompleteRateLimit = createAuthRateLimit({ maxRequests: 15, windowMs: 5 * 60_000 });

authRouter.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});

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

    if (error.type === "charset.unsupported" || error.type === "encoding.unsupported") {
      response.status(415).json({
        success: false,
        message: "Unsupported request charset or encoding",
      });
      return;
    }
  }

  next(error);
};

authRouter.post(
  "/register",
  registerRateLimit,
  express.json({ limit: "16kb" }),
  handleJsonError,
  register
);
authRouter.post(
  "/login",
  loginRateLimit,
  express.json({ limit: "16kb" }),
  handleJsonError,
  login
);

authRouter.post("/email-verification/resend", resendVerificationLimit, express.json({ limit: "4kb" }), handleJsonError, resendVerification);
authRouter.post("/email-verification/confirm", confirmVerificationLimit, express.json({ limit: "4kb" }), handleJsonError, confirmVerification);
authRouter.post("/forgot-password", forgotPasswordLimit, express.json({ limit: "4kb" }), handleJsonError, forgotPassword);
authRouter.post("/reset-password", resetPasswordLimit, express.json({ limit: "4kb" }), handleJsonError, confirmPasswordReset);
authRouter.get("/me", authenticate, getMe);
authRouter.post("/google/start", googleStartRateLimit, beginGoogleSignIn);
authRouter.post("/google/complete", googleCompleteRateLimit, express.json({ limit: "8kb" }), handleJsonError, completeGoogleSignIn);
authRouter.post("/logout", authenticate, logout);
authRouter.get("/sessions", authenticate, getSessions);
authRouter.delete("/sessions", authenticate, deleteSessions);
authRouter.delete("/sessions/:id", authenticate, deleteSession);
