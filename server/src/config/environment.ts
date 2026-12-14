import "dotenv/config";
import { z } from "zod";

const serverEnvironment = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  JWT_SECRET: z.string().refine((value) => Buffer.byteLength(value, "utf8") >= 32, {
    message: "JWT_SECRET must be at least 32 bytes",
  }),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().optional().transform((model) => model || "gemini-4-hydrogen"),
});

export const environment = serverEnvironment.parse(process.env);
