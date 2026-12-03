import { projectErrors, projectRoutes } from "./routes/projectRoutes.js";
import { workspaceDashboard } from "./controllers/dashboardController.js";
import { authenticate } from "./middlewares/authMiddleware.js";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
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
app.use("/api/projects", projectRoutes, projectErrors);
app.get("/api/dashboard", authenticate, workspaceDashboard);
app.use("/api", apiRouter);
app.use((_request, response) => {
  response.status(404).json({ success: false, message: "Route not found" });
});
app.use(handleError);
