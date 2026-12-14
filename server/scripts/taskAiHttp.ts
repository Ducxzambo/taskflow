import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import type { PrismaClient } from "@prisma/client";
import { defaultGeminiModel } from "../src/config/ai.js";

type Request = (path: string, status: number, token?: string, method?: string, body?: unknown) => Promise<any>;

const generatedTask = { title: "AI release task", description: "Prepare the release notes.", priority: "MEDIUM" };
const breakdown = { steps: ["Collect the changes.", "Verify the release notes."] };
const description = { description: "Verify the release package and publish the notes." };
const priority = { priority: "HIGH", reason: "The release is due today." };

export async function withTaskAiProviderMock(run: (inputs: string[]) => Promise<void>) {
  const inputs: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (url !== `https://generativelanguage.googleapis.com/v1beta/models/${defaultGeminiModel}:generateContent`) {
      return originalFetch(url, options);
    }
    const body = JSON.parse(String(options?.body));
    assert.equal(new Headers(options?.headers).get("x-goog-api-key"), "test-only-gemini-key");
    const input = JSON.parse(body.contents[0].parts[0].text);
    assert.deepEqual(Object.keys(input), ["brief"]);
    inputs.push(input.brief);

    if (input.brief === "Simulate Gemini rate limiting") return new Response(null, { status: 429 });
    if (input.brief === "Prepare release notes for a fictional demo.") {
      // Exercise a response beyond the ordinary client deadline and within the AI deadline.
      await delay(8_500, undefined, { signal: options?.signal ?? undefined });
    }
    const properties = body.generationConfig.responseJsonSchema.properties;
    let output = Object.hasOwn(properties, "suggestions") ? { suggestions: [generatedTask] }
      : Object.hasOwn(properties, "steps") ? breakdown
      : Object.hasOwn(properties, "reason") ? priority
      : description;
    if (input.brief === "Simulate invalid Gemini output") output = { priority: "URGENT", reason: "Invalid test value" };
    return Response.json({ candidates: [
      { finishReason: "STOP", content: { parts: [{ text: JSON.stringify(output) }] } },
    ] });
  };
  try {
    await run(inputs);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

export async function verifyTaskAiHttp(db: PrismaClient, base: string, request: Request, inputs: string[], actors: {
  ownerToken: string;
  memberToken: string;
  outsiderToken: string;
  memberEmail: string;
  otherProjectId: number;
}) {
  const { ownerToken, memberToken, outsiderToken, memberEmail, otherProjectId } = actors;
  const project = await request("/projects", 201, ownerToken, "POST", { name: "AI QA" });
  await request(`/projects/${project.id}/members`, 201, ownerToken, "POST", { email: memberEmail });
  const tasks = `/projects/${project.id}/tasks`;
  const existing = await request(tasks, 201, ownerToken, "POST", {
    title: "Stored task title", description: "Stored task requirements", priority: "LOW",
  });
  const task = `${tasks}/${existing.id}`;
  const generator = `${tasks}/ai-suggestions`;
  const details = `${task}/ai-suggestions`;
  const brief = "Prepare the release today.";

  await request(generator, 401, undefined, "POST", { brief });
  await request(generator, 403, memberToken, "POST", { brief });
  await request(generator, 404, outsiderToken, "POST", { brief });
  await request(generator, 400, ownerToken, "POST", { brief: "  " });
  await request(generator, 400, ownerToken, "POST", { brief: "a".repeat(2001) });
  await request(generator, 400, ownerToken, "POST", { brief, projectDescription: "Extra context" });
  await request(details, 401, undefined, "POST", { brief, kind: "priority" });
  await request(details, 403, memberToken, "POST", { brief, kind: "priority" });
  await request(details, 404, outsiderToken, "POST", { brief, kind: "priority" });
  await request(`/projects/${otherProjectId}/tasks/${existing.id}/ai-suggestions`, 404, outsiderToken, "POST", { brief, kind: "priority" });
  await request(details, 400, ownerToken, "POST", { brief, kind: "unknown" });
  await request(details, 400, ownerToken, "POST", { brief, kind: "description", description: "Extra context" });
  assert.equal(inputs.length, 0);

  const before = await db.task.findUniqueOrThrow({ where: { id: existing.id } });
  const activityCount = await db.taskActivity.count({ where: { taskId: existing.id } });
  assert.deepEqual(await request(generator, 200, ownerToken, "POST", { brief: ` ${brief} ` }), { suggestions: [generatedTask] });
  assert.deepEqual(await request(details, 200, ownerToken, "POST", { brief, kind: "breakdown" }), { kind: "breakdown", ...breakdown });
  assert.deepEqual(await request(details, 200, ownerToken, "POST", { brief, kind: "description" }), { kind: "description", ...description });
  assert.deepEqual(await request(details, 200, ownerToken, "POST", { brief, kind: "priority" }), { kind: "priority", ...priority });
  assert.deepEqual(inputs, [brief, brief, brief, brief]);
  assert.deepEqual(await db.task.findUniqueOrThrow({ where: { id: existing.id } }), before);
  assert.equal(await db.task.count({ where: { projectId: project.id } }), 1);
  assert.equal(await db.taskActivity.count({ where: { taskId: existing.id } }), activityCount);

  await request(details, 429, ownerToken, "POST", { brief: "Simulate Gemini rate limiting", kind: "priority" });
  await request(details, 502, ownerToken, "POST", { brief: "Simulate invalid Gemini output", kind: "priority" });
  const limited = await fetch(base + generator, {
    method: "POST", headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ brief }),
  });
  assert.equal(limited.status, 429);
  assert(Number(limited.headers.get("retry-after")) > 0);
  assert.equal(limited.headers.get("cache-control"), "private, no-store");
  assert.equal(inputs.length, 6);

  await request(tasks, 403, memberToken, "POST", generatedTask);
  await request(task, 403, memberToken, "PATCH", { priority: "HIGH" });
  const created = await request(tasks, 201, ownerToken, "POST", generatedTask);
  assert.equal(created.status, "TODO");
  assert.equal(created.assigneeId, null);
  assert.equal((await request(task, 200, ownerToken, "PATCH", description)).description, description.description);
  assert.equal((await request(task, 200, ownerToken, "PATCH", { priority: priority.priority })).priority, priority.priority);
  await request(task, 204, ownerToken, "DELETE");
  await request(`${tasks}/${created.id}`, 204, ownerToken, "DELETE");
  await request(`/projects/${project.id}`, 204, ownerToken, "DELETE");
}
