export const aiLimits = {
  inputBytes: 8 * 1024,
  outputTokens: 1024,
  responseBytes: 64 * 1024,
  timeoutMs: 15_000,
  concurrency: 2,
  requestsPerMinute: 10,
} as const;

export const defaultGeminiModel = "gemini-3.1-flash-lite";

export type AiConfig =
  | { mode: "disabled" | "mock" | "misconfigured" }
  | { mode: "gemini"; model: string; apiKey: string };

export function readAiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const mode = env.AI_PROVIDER?.trim() || "disabled";
  if (mode === "disabled" || mode === "mock") return { mode };

  const model = env.GEMINI_MODEL?.trim() || defaultGeminiModel;
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (mode !== "gemini" || !apiKey || !/^[\x21-\x7e]+$/.test(apiKey)
      || !/^gemini-[a-z0-9][a-z0-9.-]{0,95}$/.test(model)) {
    return { mode: "misconfigured" };
  }
  return { mode, model, apiKey };
}
