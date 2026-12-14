import { z } from "zod";
import { createTaskBody } from "./taskValidator.js";

const briefRequest = z.strictObject({ brief: z.string().trim().min(1).max(2_000) });
export const taskAiRequest = briefRequest.transform((body) => ({ ...body, kind: "generate" as const }));
export const taskDetailAiRequest = briefRequest.extend({ kind: z.enum(["breakdown", "description", "priority"]) });

export type TaskAiKind = z.infer<typeof taskDetailAiRequest>["kind"];

const description = z.string().trim().min(1).max(2_000);

const taskSuggestion = z.strictObject({
  title: createTaskBody.shape.title,
  description,
  priority: createTaskBody.shape.priority,
});

export const taskSuggestions = z.strictObject({ suggestions: z.array(taskSuggestion).min(1).max(3) });

export const taskBreakdown = z.strictObject({ steps: z.array(z.string().trim().min(1).max(220)).min(2).max(6) });
export const taskDescription = z.strictObject({ description });
export const taskPriority = z.strictObject({
  priority: createTaskBody.shape.priority,
  reason: z.string().trim().min(1).max(300),
});
