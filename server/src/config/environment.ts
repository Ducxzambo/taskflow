import "dotenv/config";
import { z } from "zod";

const serverEnvironment = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  JWT_SECRET: z.string().refine((value) => Buffer.byteLength(value, "utf8") >= 32, {
    message: "JWT_SECRET must be at least 32 bytes",
  }),
});

export const environment = serverEnvironment.parse(process.env);
