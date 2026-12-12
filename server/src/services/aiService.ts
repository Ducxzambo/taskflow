import { z } from "zod";
import { aiLimits, readAiConfig, type AiConfig } from "../config/ai.js";
import { requestGemini } from "./geminiTransport.js";

export type AiErrorCode = "disabled" | "misconfigured" | "invalid_input" | "busy"
  | "rate_limited" | "quota_exhausted" | "provider_auth" | "timeout"
  | "unavailable" | "blocked" | "invalid_output";

export type AiResult<T> = { ok: true; data: T }
  | { ok: false; code: AiErrorCode; retryAfterMs?: number };

type StrictObject = z.ZodObject<z.core.$ZodShape, z.core.$strict>;

// Descriptors are trusted server code. Only the second argument is caller data.
export interface AiTask<Input extends StrictObject, Output extends StrictObject> {
  readonly instruction: string;
  readonly input: Input;
  readonly output: Output;
  readonly mockOutput: z.output<Output>;
}

const schemaKeys = new Set(["type", "enum", "properties", "required", "additionalProperties",
  "items", "minItems", "maxItems", "minimum", "maximum", "title", "description"]);

function responseSchema(output: StrictObject) {
  const { $schema, ...schema } = z.toJSONSchema(output, {
    cycles: "throw",
    override: ({ jsonSchema: node }) => {
      // Zod still enforces these constraints on the returned values.
      delete node.minLength;
      delete node.maxLength;
      delete node.pattern;
      delete node.format;
      if (!node.type || Object.keys(node).some(key => !schemaKeys.has(key))
          || (node.type === "object" && node.additionalProperties !== false)) {
        throw new Error("Unsupported AI output schema");
      }
    },
  });
  return schema;
}

// Reuse the exported generateStructured in application code. The factory isolates tests.
export function createAiService(config: AiConfig, fetcher = fetch, now = Date.now) {
  let active = 0;
  const starts: number[] = [];

  return async function generateStructured<I extends StrictObject, O extends StrictObject>(
    task: AiTask<I, O>, input: z.input<I>,
  ): Promise<AiResult<z.output<O>>> {
    if (config.mode === "disabled" || config.mode === "misconfigured") {
      return { ok: false, code: config.mode };
    }
    const parsed = task.input.safeParse(input);
    if (!parsed.success) return { ok: false, code: "invalid_input" };
    let data: string;
    try {
      data = JSON.stringify(parsed.data);
      if (Buffer.byteLength(data) > aiLimits.inputBytes) return { ok: false, code: "invalid_input" };
    } catch {
      return { ok: false, code: "invalid_input" };
    }

    const time = now();
    while (starts.length && starts[0] <= time - 60_000) starts.shift();
    if (active >= aiLimits.concurrency) return { ok: false, code: "busy" };
    if (starts.length >= aiLimits.requestsPerMinute) {
      return { ok: false, code: "rate_limited", retryAfterMs: starts[0] + 60_000 - time };
    }

    // Admit synchronously before the first await. Failed provider attempts also count.
    starts.push(time);
    active++;
    try {
      const schema = responseSchema(task.output);
      let value: unknown = task.mockOutput;
      if (config.mode === "gemini") {
        const result = await requestGemini(config, task.instruction, data, schema, fetcher);
        if (!result.ok) return result;
        value = result.data;
      } else if (Buffer.byteLength(JSON.stringify(value)) > aiLimits.responseBytes) {
        return { ok: false, code: "invalid_output" };
      }
      const output = task.output.safeParse(value);
      return output.success ? { ok: true, data: output.data } : { ok: false, code: "invalid_output" };
    } catch {
      // Invalid trusted descriptor, e.g. an output transform without a JSON representation.
      return { ok: false, code: "misconfigured" };
    } finally {
      active--;
    }
  };
}

let shared: ReturnType<typeof createAiService> | undefined;
export const generateStructured: ReturnType<typeof createAiService> = (task, input) => {
  shared ??= createAiService(readAiConfig());
  return shared(task, input);
};
