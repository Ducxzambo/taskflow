import { z } from "zod";
import { environment } from "../config/environment.js";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_OUTPUT_TOKENS = 4_096;

type AiProviderErrorCode = "UNAVAILABLE" | "RATE_LIMITED" | "TIMEOUT" | "UPSTREAM_ERROR" | "INVALID_OUTPUT";

type AiProviderResult<T> = { ok: true; data: T } | { ok: false; code: AiProviderErrorCode };

const completedInteraction = z.object({
  status: z.literal("completed"),
  steps: z.array(z.object({ type: z.string(), content: z.unknown().optional() })),
});

const textOutput = z.array(z.object({ type: z.literal("text"), text: z.string() })).min(1);

export async function generateStructured<Schema extends z.ZodType>({
  instructions,
  input,
  schema,
}: {
  instructions: string;
  input: string;
  schema: Schema;
}): Promise<AiProviderResult<z.output<Schema>>> {
  const apiKey = environment.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, code: "UNAVAILABLE" };

  let outputSchema: Record<string, unknown>;
  let headers: Headers;
  try {
    outputSchema = z.toJSONSchema(schema, { io: "input" });
    delete outputSchema.$schema;
    headers = new Headers({
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": apiKey,
    });
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }

  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let responseBody: string;
  try {
    const response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      headers,
      redirect: "error",
      signal,
      body: JSON.stringify({
        model: environment.GEMINI_MODEL,
        system_instruction: instructions,
        input,
        store: false,
        generation_config: { max_output_tokens: MAX_OUTPUT_TOKENS },
        response_format: { type: "text", mime_type: "application/json", schema: outputSchema },
      }),
    });

    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 429) return { ok: false, code: "RATE_LIMITED" };
      if ([401, 403, 404].includes(response.status)) return { ok: false, code: "UNAVAILABLE" };
      return { ok: false, code: "UPSTREAM_ERROR" };
    }
    responseBody = await response.text();
  } catch {
    return { ok: false, code: signal.aborted ? "TIMEOUT" : "UPSTREAM_ERROR" };
  }

  try {
    const interaction = completedInteraction.parse(JSON.parse(responseBody));
    // Gemini can include separate thought steps before its final model output.
    const output = interaction.steps.filter((step) => step.type === "model_output").at(-1);
    const parts = textOutput.parse(output?.content);
    const json: unknown = JSON.parse(parts.map((part) => part.text).join(""));
    return { ok: true, data: schema.parse(json) };
  } catch {
    return { ok: false, code: "INVALID_OUTPUT" };
  }
}
