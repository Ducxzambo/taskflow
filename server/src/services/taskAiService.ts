import { prisma } from "../config/database.js";
import { taskAiBrief, taskBreakdown, taskDescription, taskPriority, taskSuggestions, type TaskAiKind } from "../validators/taskAiValidator.js";
import { generateStructured } from "./aiService.js";
import { projectReadWhere } from "./projectAccess.js";

const REQUESTS_PER_MINUTE = 6;
const MAX_ACTIVE_WINDOWS = 4_096;
const requestWindows = new Map<number, { count: number; expiresAt: number }>();

export async function taskAiAccess(projectId: number, userId: number, taskId?: number) {
  const where = projectReadWhere(projectId, userId);
  const project = taskId === undefined
    ? await prisma.project.findFirst({ where, select: { ownerId: true } })
    : (await prisma.task.findFirst({
      where: { id: taskId, project: where },
      select: { project: { select: { ownerId: true } } },
    }))?.project;
  if (!project) return "missing";
  return project.ownerId === userId ? "allowed" : "forbidden";
}

// Fixed windows expire in insertion order, so idle accounts do not keep slots indefinitely.
export function taskAiRetryAfter(userId: number): number | undefined {
  const now = performance.now();
  for (const [id, window] of requestWindows) {
    if (window.expiresAt > now) break;
    requestWindows.delete(id);
  }
  let window = requestWindows.get(userId);
  if (!window && requestWindows.size < MAX_ACTIVE_WINDOWS) {
    window = { count: 0, expiresAt: now + 60_000 };
    requestWindows.set(userId, window);
  }
  if (window && window.count < REQUESTS_PER_MINUTE) {
    window.count++;
    return;
  }
  const nextSlot = window ?? requestWindows.values().next().value;
  return Math.ceil(((nextSlot?.expiresAt ?? now + 60_000) - now) / 1_000);
}

const taskAiPrompts = {
  generate: {
    instruction: "Suggest one to three concrete tasks. Give each task a concise title, one or two sentences of actionable requirements, and a LOW, MEDIUM or HIGH priority. Do not invent deadlines or assignees.",
    output: taskSuggestions,
    mockOutput: { suggestions: [{ title: "Plan the task", description: "Define the expected outcome and acceptance criteria.", priority: "MEDIUM" as const }] },
  },
  breakdown: {
    instruction: "Break down a task into two to six ordered, actionable steps. Write each step as a short plain-text instruction without leading numbering.",
    output: taskBreakdown,
    mockOutput: { steps: ["Define the required outcome.", "Implement the work and verify the result."] },
  },
  description: {
    instruction: "Write concise, actionable task requirements with a clear outcome. Output only the new task description in the description field. Do not invent facts.",
    output: taskDescription,
    mockOutput: { description: "Complete the requested work and verify the result against the acceptance criteria." },
  },
  priority: {
    instruction: "Suggest LOW, MEDIUM or HIGH priority based on the stated urgency and impact. Briefly explain your choice. Use MEDIUM if the brief gives no reason to prioritize or deprioritize the task.",
    output: taskPriority,
    mockOutput: { priority: "MEDIUM" as const, reason: "Review the urgency and impact before deciding on priority." },
  },
};

type TaskAiOutput = (typeof taskAiPrompts)[keyof typeof taskAiPrompts]["output"];

export async function generateTaskAi(brief: string, kind: TaskAiKind | "generate" = "generate") {
  const descriptor = taskAiPrompts[kind];
  const result = await generateStructured<typeof taskAiBrief, TaskAiOutput>({
    ...descriptor,
    input: taskAiBrief,
    instruction: `${descriptor.instruction} Base the result solely on the supplied brief and write in its language.`,
  }, { brief });
  if (!result.ok || kind === "generate") return result;
  return { ok: true, data: { kind, ...result.data } } as const;
}
