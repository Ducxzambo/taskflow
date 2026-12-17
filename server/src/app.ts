import { authRouter } from "./routes/authRoutes.js";
import { taskRoutes } from "./routes/taskRoutes.js";
import { userRouter } from "./routes/userRoutes.js";
import { adminUserRouter } from "./routes/adminUserRoutes.js";
import { adminProjectRouter } from "./routes/adminProjectRoutes.js";
import { workspaceDashboard } from "./controllers/dashboardController.js";
import { authenticate } from "./middlewares/authMiddleware.js";
import { protectBrowserWrites } from "./middlewares/sessionCookie.js";
import { projectErrors, projectRoutes } from "./routes/projectRoutes.js";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { fileURLToPath } from "node:url";
import { prisma } from "./config/database.js";
import { environment } from "./config/environment.js";

export const apiRouter = express.Router();

apiRouter.get("/health", async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.json({ success: true, message: "TaskFlow API is running", database: "connected" });
  } catch {
    response.status(503).json({ success: false, message: "Database connection failed" });
  }
});

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  console.error("Request failed", error instanceof Error ? error.name : "Unknown error");
  response.status(500).json({ success: false, message: "Internal server error" });
};

export const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: environment.CLIENT_URL }));
apiRouter.use(protectBrowserWrites);
apiRouter.use("/auth", authRouter);
apiRouter.use(taskRoutes);
apiRouter.use("/projects", projectRoutes, projectErrors);
apiRouter.get("/dashboard", authenticate, workspaceDashboard);
apiRouter.use("/users", userRouter);
apiRouter.use("/admin/users", adminUserRouter);
apiRouter.use("/admin/projects", adminProjectRouter);
const notFound: express.RequestHandler = (_request, response) => {
  response.status(404).json({ success: false, message: "Route not found" });
};
app.use("/api", apiRouter, notFound);
if (process.env.NODE_ENV === "production") {
  const clientDirectory = fileURLToPath(new URL("../../client/dist/", import.meta.url));
  app.use(express.static(clientDirectory, { index: false, redirect: false }));
  const pages = [
    "/", "/login", "/register", "/auth/google/callback", "/verify-email", "/forgot-password",
    "/reset-password", "/account", "/dashboard", "/tasks", "/tasks/me", "/projects",
    "/admin/users", "/admin/projects", /^\/admin\/projects\/\d+\/?$/,
    /^\/projects\/\d+(?:\/members|\/tasks(?:\/\d+)?)?\/?$/,
  ];
  app.get(pages, (_request, response) => {
    response.set("Cache-Control", "no-cache").sendFile("index.html", { root: clientDirectory });
  });
}
app.use(notFound);
app.use(handleError);
