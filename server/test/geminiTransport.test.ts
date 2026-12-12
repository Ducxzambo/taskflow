import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { z } from "zod";
import { aiLimits, defaultGeminiModel } from "../src/config/ai.js";
import { createAiService } from "../src/services/aiService.js";

const config = { mode: "gemini", model: defaultGeminiModel, apiKey: "fixture-only" } as const;
const task = {
  instruction: "Classify the synthetic aggregate.",
  input: z.strictObject({ open: z.int().nonnegative() }),
  output: z.strictObject({ level: z.enum(["normal", "high"]) }),
  mockOutput: { level: "normal" as const },
};
const input = { open: 2 };
const answer = { level: "normal" };
function reply(text: string, finishReason = "STOP") {
  return { candidates: [{ finishReason, content: { parts: [{ text }] } }] };
}

test("native HTTP integration builds a scoped Gemini request and validates the visible JSON", async t => {
  let body = "";
  let keyHeader: string | string[] | undefined;
  let path: string | undefined;
  let method: string | undefined;
  const server = createServer(async (req, res) => {
    method = req.method;
    path = req.url;
    keyHeader = req.headers["x-goog-api-key"];
    for await (const chunk of req) body += chunk;
    res.end(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [
      { thought: true, text: "internal fixture" }, { text: '{"level":' }, { text: '"normal"}' },
    ] } }] }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const addr = server.address();
  assert(addr && typeof addr === "object");
  let requestedOrigin: string | undefined;
  let redirectMode: string | undefined;
  const generate = createAiService(config, (target, init) => {
    const url = new URL(String(target));
    requestedOrigin = url.origin;
    redirectMode = init?.redirect;
    return fetch(`http://127.0.0.1:${addr.port}${url.pathname}`, init);
  });
  assert.deepEqual(await generate(task, input), { ok: true, data: answer });
  assert.equal(method, "POST");
  assert.equal(requestedOrigin, "https://generativelanguage.googleapis.com");
  assert.equal(path, `/v1beta/models/${defaultGeminiModel}:generateContent`);
  assert.equal(redirectMode, "error");
  assert.equal(keyHeader, config.apiKey);
  assert(!body.includes(config.apiKey));
  const payload = JSON.parse(body);
  assert.deepEqual(payload.contents, [{ role: "user", parts: [{ text: '{"open":2}' }] }]);
  assert.equal(payload.systemInstruction.parts[0].text, task.instruction);
  assert.equal(payload.generationConfig.candidateCount, 1);
  assert.equal(payload.generationConfig.maxOutputTokens, 1024);
  assert.deepEqual(payload.generationConfig.thinkingConfig, { thinkingLevel: "MINIMAL" });
  assert.equal(payload.generationConfig.responseMimeType, "application/json");
  const schema = payload.generationConfig.responseJsonSchema;
  assert.deepEqual(schema.required, ["level"]);
  assert.deepEqual(schema.properties.level.enum, ["normal", "high"]);
  assert.equal(schema.additionalProperties, false);
  assert(!("tools" in payload));
});

test("model overrides preserve the output cap and use model-specific defaults", async () => {
  let payload;
  let target: string | undefined;
  const generate = createAiService({ ...config, model: "gemini-other" }, async (url, init) => {
    target = String(url);
    payload = JSON.parse(String(init?.body)).generationConfig;
    return Response.json(reply(JSON.stringify(answer)));
  });
  assert.equal((await generate(task, input)).ok, true);
  assert(target?.endsWith("/gemini-other:generateContent"));
  assert(payload && typeof payload === "object");
  assert.equal((payload as { maxOutputTokens: number }).maxOutputTokens, 1024);
  assert(!("thinkingConfig" in payload));
});

test("blocked, truncated, malformed and schema-invalid outputs never become suggestions", async () => {
  for (const [body, code] of [
    [{ promptFeedback: { blockReason: "SAFETY" } }, "blocked"],
    [{ candidates: [{ finishReason: "SAFETY" }] }, "blocked"],
    [reply(JSON.stringify(answer), "MAX_TOKENS"), "invalid_output"],
    [reply("plain text"), "invalid_output"],
    [reply('{"level":"wrong"}'), "invalid_output"],
    [reply('{"level":"normal","extra":1}'), "invalid_output"],
    [reply("{}"), "invalid_output"], [{ candidates: [] }, "invalid_output"],
    [{ candidates: [null] }, "invalid_output"],
  ] as const) {
    const generate = createAiService(config, async () => Response.json(body));
    assert.deepEqual(await generate(task, input), { ok: false, code });
  }
});

test("bounds streamed response bytes without trusting Content-Length", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) { controller.enqueue(new Uint8Array(8192)); },
    cancel() { cancelled = true; },
  });
  const generate = createAiService(config, async () =>
    new Response(stream, { headers: { "content-length": "1" } }));
  assert.deepEqual(await generate(task, input), { ok: false, code: "invalid_output" });
  assert.equal(cancelled, true);
});

test("provider errors are classified without echoing upstream details or retrying", async () => {
  const quota = { "@type": "type.googleapis.com/google.rpc.QuotaFailure",
    violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] };
  const invalidKey = { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" };
  for (const [status, details, code] of [
    [400, [invalidKey], "provider_auth"], [401, [], "provider_auth"], [403, [], "provider_auth"],
    [429, [quota], "quota_exhausted"], [429, [], "rate_limited"], [503, [], "unavailable"],
    [404, [], "misconfigured"], [504, [], "timeout"],
  ] as const) {
    let sends = 0;
    const generate = createAiService(config, async () => {
      sends++;
      return Response.json({ error: { details, message: "private diagnostic" } },
        { status, headers: { "retry-after": "7" } });
    });
    const expected = code === "rate_limited" ? { ok: false, code, retryAfterMs: 7000 } : { ok: false, code };
    assert.deepEqual(await generate(task, input), expected);
    assert.equal(sends, 1);
  }
});

test("15-second deadline aborts a stalled native HTTP body and frees the slot", async t => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.write("{");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const addr = server.address();
  assert(addr && typeof addr === "object");
  let sends = 0;
  const generate = createAiService(config, (_target, init) => {
    sends++;
    if (sends > 1) return Promise.resolve(Response.json(reply(JSON.stringify(answer))));
    return fetch(`http://127.0.0.1:${addr.port}`, init);
  });
  const start = performance.now();
  assert.deepEqual(await generate(task, input), { ok: false, code: "timeout" });
  assert(performance.now() - start >= aiLimits.timeoutMs - 100);
  assert.deepEqual(await generate(task, input), { ok: true, data: answer });
});
