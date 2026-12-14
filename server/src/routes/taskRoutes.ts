import { json, raw, Router, type ErrorRequestHandler } from "express";
import { getProjectTask, listProjectTasks, getTaskCreationOptions, postProjectTask, listMyTasks, changeProjectTask } from "../controllers/taskController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
import { changeComment, getTaskFeed, getNotifications, readNotification } from '../controllers/collaborationController.js';
import { checkAttachmentUpload, deleteAttachment, getAttachment, getAttachments, postAttachment } from '../controllers/attachmentController.js';
import { MAX_ATTACHMENT_BYTES } from '../validators/attachmentValidator.js';
import { getSubmissions, writeSubmission } from '../controllers/submissionController.js';
import { suggestTaskAi } from "../controllers/taskAiController.js";

export const taskRoutes = Router();

taskRoutes.get("/projects/:projectId/tasks", authenticate, listProjectTasks);
taskRoutes.get("/projects/:projectId/tasks/options", authenticate, getTaskCreationOptions);
taskRoutes.get("/projects/:projectId/tasks/:taskId", authenticate, getProjectTask);

const taskJsonError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (typeof error === "object" && error !== null && "type" in error) {
    const statuses: Record<string, number> = {
      "entity.parse.failed": 400, "entity.too.large": 413,
      "charset.unsupported": 415, "encoding.unsupported": 415,
    };
    const status = statuses[String(error.type)];
    if (status) {
      response.status(status).json({ success: false, message: "Invalid task request body" });
      return;
    }
  }
  next(error);
};

taskRoutes.post("/projects/:projectId/tasks", authenticate, json({ limit: "16kb" }), taskJsonError, postProjectTask);
taskRoutes.post("/projects/:projectId/tasks/ai-suggestions", authenticate, json({ limit: "16kb" }), taskJsonError, suggestTaskAi);
taskRoutes.post("/projects/:projectId/tasks/:taskId/ai-suggestions", authenticate, json({ limit: "16kb" }), taskJsonError, suggestTaskAi);
taskRoutes.patch("/projects/:projectId/tasks/:taskId", authenticate, json({ limit: "16kb" }), taskJsonError, changeProjectTask);
taskRoutes.delete("/projects/:projectId/tasks/:taskId", authenticate, changeProjectTask);
taskRoutes.get("/tasks/me", authenticate, listMyTasks);
taskRoutes.get('/projects/:projectId/tasks/:taskId/comments', authenticate, getTaskFeed);
taskRoutes.post('/projects/:projectId/tasks/:taskId/comments', authenticate, json({ limit: '16kb' }), taskJsonError, changeComment);
taskRoutes.patch('/projects/:projectId/tasks/:taskId/comments/:commentId', authenticate, json({ limit: '16kb' }), taskJsonError, changeComment);
taskRoutes.delete('/projects/:projectId/tasks/:taskId/comments/:commentId', authenticate, changeComment);
taskRoutes.get('/projects/:projectId/tasks/:taskId/activity', authenticate, getTaskFeed);
taskRoutes.get('/notifications', authenticate, getNotifications);
taskRoutes.patch('/notifications/:notificationId/read', authenticate, readNotification);

taskRoutes.get('/projects/:projectId/tasks/:taskId/attachments', authenticate, getAttachments);
taskRoutes.post('/projects/:projectId/tasks/:taskId/attachments', authenticate, checkAttachmentUpload,
  raw({ type: () => true, limit: MAX_ATTACHMENT_BYTES, inflate: false }), taskJsonError, postAttachment);
taskRoutes.get('/projects/:projectId/tasks/:taskId/attachments/:attachmentId', authenticate, getAttachment);
taskRoutes.delete('/projects/:projectId/tasks/:taskId/attachments/:attachmentId', authenticate, deleteAttachment);

taskRoutes.get('/projects/:projectId/tasks/:taskId/submissions', authenticate, getSubmissions);
taskRoutes.post('/projects/:projectId/tasks/:taskId/submissions', authenticate, json({ limit: '16kb' }), taskJsonError, writeSubmission);
taskRoutes.patch('/projects/:projectId/tasks/:taskId/submissions/:submissionId', authenticate, json({ limit: '16kb' }), taskJsonError, writeSubmission);
taskRoutes.post('/projects/:projectId/tasks/:taskId/submissions/:submissionId/submit', authenticate, writeSubmission);
taskRoutes.post('/projects/:projectId/tasks/:taskId/submissions/:submissionId/review', authenticate, json({ limit: '16kb' }), taskJsonError, writeSubmission);
taskRoutes.get('/projects/:projectId/tasks/:taskId/submissions/:submissionId/attachments', authenticate, getAttachments);
taskRoutes.post('/projects/:projectId/tasks/:taskId/submissions/:submissionId/attachments', authenticate, checkAttachmentUpload,
  raw({ type: () => true, limit: MAX_ATTACHMENT_BYTES, inflate: false }), taskJsonError, postAttachment);
taskRoutes.get('/projects/:projectId/tasks/:taskId/submissions/:submissionId/attachments/:attachmentId', authenticate, getAttachment);
taskRoutes.delete('/projects/:projectId/tasks/:taskId/submissions/:submissionId/attachments/:attachmentId', authenticate, deleteAttachment);
