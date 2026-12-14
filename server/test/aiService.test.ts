import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { aiLimits, defaultGeminiModel, readAiConfig } from "../src/config/ai.js";
import { createAiService } from "../src/services/aiService.js";

const task = {
  instruction: "Suggest a short label.",
  input: z.strictObject({ title: z.string() }),
  output: z.strictObject({ label: z.enum(["planned", "ready"]) }),
  mockOutput: { label: "planned" as const },
};
const input = { title: "Synthetic planning" };
const offline: typeof fetch = () => assert.fail("Unexpected network call");
const gemini = { mode: "gemini", model: defaultGeminiModel, apiKey: "fixture-only" } as const;

test("configuration defaults to disabled and validates Gemini configuration in isolation", () => {
  assert.deepEqual(readAiConfig({}), { mode: "disabled" });
  assert.deepEqual(readAiConfig({ AI_PROVIDER: "mock" }), { mode: "mock" });
  for (const env of [
    { AI_PROVIDER: "typo" }, { AI_PROVIDER: "gemini" },
    { AI_PROVIDER: "gemini", GEMINI_API_KEY: "fixture", GEMINI_MODEL: "../other" },
    { AI_PROVIDER: "gemini", GEMINI_API_KEY: "a\nb" },
  ]) assert.deepEqual(readAiConfig(env), { mode: "misconfigured" });
  assert.deepEqual(readAiConfig({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "fixture-only" }), gemini);
  assert.equal(readAiConfig({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "fixture", GEMINI_MODEL: "gemini-other" }).mode, "gemini");
});

test("disabled and misconfigured modes return safe errors offline", async () => {
  for (const mode of ["disabled", "misconfigured"] as const) {
    assert.deepEqual(await createAiService({ mode }, offline)(task, input), { ok: false, code: mode });
  }
});

test("mock returns deterministic validated data and rejects bad fixtures", async () => {
  const run = createAiService({ mode: "mock" }, offline);
  for (let i = 0; i < 2; i++) assert.deepEqual(await run(task, input), { ok: true, data: task.mockOutput });
  const bad = { label: "ready" as const, unexpected: "hidden" };
  assert.deepEqual(await run({ ...task, mockOutput: bad }, input), { ok: false, code: "invalid_output" });
});

test("unsupported output schemas fail offline and oversized mock responses are rejected", async () => {
  const unbounded = { ...task, output: z.strictObject({ label: z.unknown() }) };
  assert.deepEqual(await createAiService(gemini, offline)(unbounded, input), { ok: false, code: "misconfigured" });
  const large = { ...task, output: z.strictObject({ label: z.string() }),
    mockOutput: { label: "x".repeat(aiLimits.responseBytes) } };
  assert.deepEqual(await createAiService({ mode: "mock" }, offline)(large, input), { ok: false, code: "invalid_output" });
});

test("strict projections and UTF-8 byte limit apply before network and rate admission", async () => {
  const run = createAiService({ mode: "mock" }, offline);
  const unexpected = { ...input, email: "synthetic@example.invalid" };
  const n = aiLimits.inputBytes - Buffer.byteLength(JSON.stringify({ title: "" }));
  for (const value of [unexpected, { title: "x".repeat(n + 1) }, { title: "ồ".repeat(n / 2) }]) {
    assert.deepEqual(await run(task, value), { ok: false, code: "invalid_input" });
  }
  assert.equal((await run(task, { title: "x".repeat(n) })).ok, true);
});

test("at most two concurrent requests, no queue, slots released after a network failure", async () => {
  let release!: () => void;
  const stalled = new Promise<void>(resolve => { release = resolve; });
  let sends = 0;
  const run = createAiService(gemini, async () => {
    sends++;
    await stalled;
    throw new Error("private upstream diagnostic");
  });
  const first = run(task, input);
  const second = run(task, input);
  assert.deepEqual(await run(task, input), { ok: false, code: "busy" });
  assert.equal(sends, 2);
  release();
  for (const reply of await Promise.all([first, second, runAfterRelease()])) {
    assert.deepEqual(reply, { ok: false, code: "unavailable" });
  }
  async function runAfterRelease() {
    await first;
    return run(task, input);
  }
  assert.equal(sends, 3);
});

test("rolling window counts failed attempts across descriptors and reopens at the boundary", async () => {
  let now = 100;
  let sends = 0;
  const run = createAiService(gemini, async () => { sends++; throw new Error(); }, () => now);
  for (let i = 0; i < 10; i++) {
    assert.deepEqual(await run(task, input), { ok: false, code: "unavailable" });
  }
  now += 59_999;
  assert.deepEqual(await run({ ...task, instruction: "Another task." }, input),
    { ok: false, code: "rate_limited", retryAfterMs: 1 });
  assert.equal(sends, 10);
  now++;
  assert.deepEqual(await run(task, input), { ok: false, code: "unavailable" });
  assert.equal(sends, 11);
});
