import type { RequestHandler, Response } from "express";
import { generateTaskAi, taskAiAccess, taskAiRetryAfter } from "../services/taskAiService.js";
import { taskAiRequest, taskDetailAiRequest } from "../validators/taskAiValidator.js";
import { taskProjectParams, taskRouteId } from "../validators/taskValidator.js";

const taskAiParams = taskProjectParams.extend({ taskId: taskRouteId.optional() });

const providerErrors = {
  RATE_LIMITED: { status: 429, message: "AI is receiving too many requests. Try again shortly." },
  UNAVAILABLE: { status: 503, message: "AI suggestions are currently unavailable." },
  TIMEOUT: { status: 504, message: "AI took too long to respond. Try again." },
  UPSTREAM_ERROR: { status: 502, message: "AI could not generate a suggestion. Try again." },
  INVALID_OUTPUT: { status: 502, message: "AI returned an unusable suggestion. Try again." },
};

function replyWithSuggestion(response: Response, result: Awaited<ReturnType<typeof generateTaskAi>>) {
  if (result.ok) {
    response.json({ success: true, data: result.data });
  } else {
    const { status, message } = providerErrors[result.code];
    response.status(status).json({ success: false, message });
  }
}

export const suggestTaskAi: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  if (userId === undefined) throw new Error("Task AI requires authentication middleware");
  response.set("Cache-Control", "private, no-store");

  const params = taskAiParams.safeParse(request.params);
  if (!params.success) {
    response.status(400).json({ success: false, message: "Invalid project or task ID" });
    return;
  }
  const { projectId, taskId } = params.data;
  const body = (taskId === undefined ? taskAiRequest : taskDetailAiRequest).safeParse(request.body);
  if (!body.success) {
    response.status(400).json({ success: false, message: "Check the AI tool and enter a brief of 1 to 2,000 characters." });
    return;
  }

  const access = await taskAiAccess(projectId, userId, taskId);
  if (access === "missing") {
    response.status(404).json({ success: false, message: taskId === undefined ? "Project not found" : "Task not found" });
    return;
  }
  if (access === "forbidden") {
    response.status(403).json({ success: false, message: "Only the project owner can request AI suggestions." });
    return;
  }

  const retryAfter = taskAiRetryAfter(userId);
  if (retryAfter !== undefined) {
    response.set("Retry-After", String(retryAfter));
    response.status(429).json({ success: false, message: "Too many AI requests. Try again shortly." });
    return;
  }

  replyWithSuggestion(response, await generateTaskAi(body.data.brief, body.data.kind));
};
