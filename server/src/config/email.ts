import "dotenv/config";
import { z } from "zod";
import { createEmailService, mailboxSchema, type EmailRequest, type EmailTransport } from "../services/emailService.js";
import { createGmailTransport } from "../services/gmailTransport.js";

const gmailEnvironment = z.object({
  EMAIL_TRANSPORT: z.literal("gmail"),
  GMAIL_FROM_EMAIL: mailboxSchema,
  GMAIL_CLIENT_ID: z.string().trim().min(1),
  GMAIL_CLIENT_SECRET: z.string().trim().min(1),
  GMAIL_REFRESH_TOKEN: z.string().trim().min(1),
});

export function configureEmail(values: NodeJS.ProcessEnv) {
  const mode = values.EMAIL_TRANSPORT?.trim() || "disabled";
  const gmail = gmailEnvironment.safeParse({
    EMAIL_TRANSPORT: mode,
    GMAIL_FROM_EMAIL: values.GMAIL_FROM_EMAIL,
    GMAIL_CLIENT_ID: values.GMAIL_CLIENT_ID,
    GMAIL_CLIENT_SECRET: values.GMAIL_CLIENT_SECRET,
    GMAIL_REFRESH_TOKEN: values.GMAIL_REFRESH_TOKEN,
  });
  const sender = gmail.success ? gmail.data.GMAIL_FROM_EMAIL : null;
  let transport: EmailTransport | null = null;
  if (gmail.success) {
    transport = createGmailTransport({
      from: gmail.data.GMAIL_FROM_EMAIL,
      clientId: gmail.data.GMAIL_CLIENT_ID,
      clientSecret: gmail.data.GMAIL_CLIENT_SECRET,
      refreshToken: gmail.data.GMAIL_REFRESH_TOKEN,
    });
  } else if (mode !== "disabled") {
    // Configuration errors are isolated from application startup and other business actions.
    transport = async () => "failed";
  }

  const service = createEmailService({ transport, clientUrl: values.CLIENT_URL ?? "http://localhost:5173" });
  return { service, sender };
}

export const { service: emailService, sender: emailSender } = configureEmail(process.env);

export function queueEmail(request: EmailRequest) {
  void Promise.resolve().then(() => emailService.send(request))
    .catch(() => console.warn("TaskFlow email", { kind: request.template.kind, status: "failed" }));
}
