import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { z } from "zod";

process.env.JWT_SECRET = "test-only-signing-key-for-ai-provider";
process.env.GEMINI_API_KEY = "";
process.env.GEMINI_MODEL = "";

const { environment } = await import("../src/config/environment.js");
const { generateStructured } = await import("../src/services/aiProvider.js");

const apiKey = "test-only-gemini-key";
const defaultModel = environment.GEMINI_MODEL;
const request = {
  instructions: "Suggest a title and priority for a demo task.",
  input: "Prepare a demo release.",
  schema: z.strictObject({ title: z.string().min(1), priority: z.enum(["LOW", "MEDIUM", "HIGH"]) }),
};

beforeEach(() => {
  environment.GEMINI_API_KEY = apiKey;
  environment.GEMINI_MODEL = defaultModel;
});
afterEach(() => mock.restoreAll());

function completedOutput(...texts: string[]) {
  return Response.json({
    status: "completed",
    steps: [
      { type: "thought", summary: [] },
      { type: "model_output", content: texts.map((text) => ({ type: "text", text })) },
    ],
  });
}

test("accepts empty optional settings and skips Gemini without a key", async () => {
  assert.equal(defaultModel, "gemini-4-hydrogen");
  environment.GEMINI_API_KEY = "";
  const fetchMock = mock.method(globalThis, "fetch", async () => new Response());

  assert.deepEqual(await generateStructured(request), { ok: false, code: "UNAVAILABLE" });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("sends a single private structured request and validates the completed output", async () => {
  environment.GEMINI_MODEL = "gemini-test-model";
  const fetchMock = mock.method(globalThis, "fetch", async () =>
    completedOutput('{"title":"Prepare demo",', '"priority":"MEDIUM"}'));

  assert.deepEqual(await generateStructured(request), {
    ok: true,
    data: { title: "Prepare demo", priority: "MEDIUM" },
  });
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(options?.method, "POST");
  assert.equal(options?.redirect, "error");
  const headers = new Headers(options?.headers);
  assert.equal(headers.get("content-type"), "application/json");
  assert.equal(headers.get("x-goog-api-key"), apiKey);
  assert.equal(headers.get("api-revision"), "2026-05-20");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    model: "gemini-test-model",
    system_instruction: request.instructions,
    input: request.input,
    store: false,
    generation_config: { max_output_tokens: 4_096 },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1 },
          priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
        },
        required: ["title", "priority"],
        additionalProperties: false,
      },
    },
  });
});

test("rejects a schema that cannot be converted before calling Gemini", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => new Response());

  assert.deepEqual(await generateStructured({ ...request, schema: z.date() }), { ok: false, code: "UNAVAILABLE" });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("rejects malformed, invalid, incomplete and absent output", async (context) => {
  const cases = [
    { name: "invalid response JSON", response: () => new Response("invalid") },
    { name: "invalid output JSON", response: () => completedOutput("invalid") },
    { name: "wrong priority", response: () => completedOutput('{"title":"Demo","priority":"URGENT"}') },
    { name: "wrong title", response: () => completedOutput('{"title":"","priority":"LOW"}') },
    { name: "incomplete", response: () => Response.json({ status: "incomplete", steps: [] }) },
    { name: "no model output", response: () => Response.json({ status: "completed", steps: [] }) },
  ];

  for (const { name, response } of cases) {
    await context.test(name, async (subtest) => {
      const fetchMock = subtest.mock.method(globalThis, "fetch", async () => response());
      assert.deepEqual(await generateStructured(request), { ok: false, code: "INVALID_OUTPUT" });
      assert.equal(fetchMock.mock.callCount(), 1);
    });
  }
});

test("maps HTTP errors to safe result codes", async (context) => {
  const cases = [
    { status: 401, code: "UNAVAILABLE" },
    { status: 403, code: "UNAVAILABLE" },
    { status: 404, code: "UNAVAILABLE" },
    { status: 429, code: "RATE_LIMITED" },
    { status: 503, code: "UPSTREAM_ERROR" },
  ];

  for (const { status, code } of cases) {
    await context.test(String(status), async (subtest) => {
      const fetchMock = subtest.mock.method(globalThis, "fetch", async () =>
        new Response(`${apiKey} ${request.input}`, { status }));
      assert.deepEqual(await generateStructured(request), { ok: false, code });
      assert.equal(fetchMock.mock.callCount(), 1);
    });
  }
});

test("maps network failures without returning raw error details", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => {
    throw new Error(`${apiKey} ${request.input}`);
  });

  assert.deepEqual(await generateStructured(request), { ok: false, code: "UPSTREAM_ERROR" });
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("applies the 20-second deadline while reading the response", async () => {
  const controller = new AbortController();
  const timeoutMock = mock.method(AbortSignal, "timeout", (milliseconds: number) => {
    assert.equal(milliseconds, 20_000);
    return controller.signal;
  });
  const fetchMock = mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, options?: RequestInit) => {
    assert.equal(options?.signal, controller.signal);
    return new Response(new ReadableStream({
      pull(stream) {
        controller.abort(new DOMException("Timed out", "TimeoutError"));
        stream.error(controller.signal.reason);
      },
    }));
  });

  assert.deepEqual(await generateStructured(request), { ok: false, code: "TIMEOUT" });
  assert.equal(timeoutMock.mock.callCount(), 1);
  assert.equal(fetchMock.mock.callCount(), 1);
});
