import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { readAiConfig } from "../src/config/ai.js";
import { createAiService } from "../src/services/aiService.js";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
const settings = readAiConfig();
const smoke = {
  instruction: "Classify the synthetic connectivity check. Return status ready.",
  input: z.strictObject({ check: z.literal("synthetic") }),
  output: z.strictObject({ status: z.enum(["ready"]) }),
  mockOutput: { status: "ready" as const },
};
const result = await createAiService(settings)(smoke, { check: "synthetic" });
if (result.ok) {
  console.log(settings.mode === "mock" ? "AI smoke: mock passed (offline)" : "AI smoke: Gemini passed");
} else {
  console.error(`AI smoke: ${result.code}`);
  process.exitCode = 1;
}
