import { createHash } from "node:crypto";
import { z } from "zod";
import { emailTemplateSchema, renderEmail } from "./emailTemplates.js";

export const mailboxSchema = z.email().max(254);
const requestSchema = z.strictObject({
  eventId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/),
  to: mailboxSchema,
  template: emailTemplateSchema,
});

export type EmailRequest = z.infer<typeof requestSchema>;
export type EmailMessage = ReturnType<typeof renderEmail> & { to: string; id: string };
type TransportResult = "accepted" | "failed" | "uncertain";
export type EmailTransport = (message: EmailMessage) => Promise<TransportResult>;
export type EmailDeliveryResult = TransportResult | "disabled" | "busy" | "invalid";
type FailureStatus = Exclude<EmailDeliveryResult, "accepted" | "disabled">;
type RecentDelivery = { result: TransportResult; expiresAt: number };

const maxParallel = 4;
const maxOutstanding = 16;
const maxTracked = 1000;
const deduplicationWindow = 60 * 60_000;

export function trustedMailOrigin(clientUrl: string) {
  try {
    const url = new URL(clientUrl);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || (url.protocol !== "https:" && !(local && url.protocol === "http:"))) return null;
    return new URL(url.origin);
  } catch {
    return null;
  }
}

export function createEmailService({
  clientUrl,
  transport,
  now = Date.now,
  report = (failure) => console.warn("TaskFlow email", failure),
}: {
  clientUrl: string;
  transport: EmailTransport | null;
  now?: () => number;
  report?: (failure: { kind?: EmailRequest["template"]["kind"]; status: FailureStatus }) => void;
}) {
  const origin = trustedMailOrigin(clientUrl);
  const pending = new Map<string, Promise<EmailDeliveryResult>>();
  const recent = new Map<string, RecentDelivery>();
  const queue: Array<() => Promise<void>> = [];
  let active = 0;

  function reportFailure(status: FailureStatus, kind?: EmailRequest["template"]["kind"]) {
    try {
      report(kind ? { kind, status } : { status });
    } catch {
      // Logging must not affect a delivery result or stop the queue.
    }
  }

  function runNext() {
    while (active < maxParallel) {
      const job = queue.shift();
      if (!job) return;
      active++;
      void job().finally(() => {
        active--;
        runNext();
      });
    }
  }

  return {
    send(input: EmailRequest): Promise<EmailDeliveryResult> {
      if (!transport) return Promise.resolve("disabled");
      const parsed = requestSchema.safeParse(input);
      if (!parsed.success || !origin) {
        reportFailure("invalid");
        return Promise.resolve("invalid");
      }
      const { eventId, to, template } = parsed.data;
      const kind = template.kind;
      const id = createHash("sha256").update(JSON.stringify([kind, eventId, to.toLowerCase()])).digest("hex");
      const inFlight = pending.get(id);
      if (inFlight) return inFlight;

      const time = now();
      for (const [key, delivery] of recent) {
        if (delivery.expiresAt <= time) recent.delete(key);
      }
      const previous = recent.get(id);
      if (previous) return Promise.resolve(previous.result);
      if (pending.size >= maxOutstanding || pending.size + recent.size >= maxTracked) {
        reportFailure("busy", kind);
        return Promise.resolve("busy");
      }

      const result = new Promise<EmailDeliveryResult>((resolve) => {
        queue.push(async () => {
          let status: TransportResult;
          try {
            status = await transport({ id, to, ...renderEmail(template, origin) });
          } catch {
            status = "uncertain";
          }
          if (status !== "failed") {
            recent.set(id, { result: status, expiresAt: now() + deduplicationWindow });
          }
          pending.delete(id);
          resolve(status);
          if (status !== "accepted") reportFailure(status, kind);
        });
      });
      pending.set(id, result);
      runNext();
      return result;
    },
  };
}
