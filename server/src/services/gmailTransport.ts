import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { EmailMessage, EmailTransport } from "./emailService.js";

const tokenEndpoint = "https://oauth2.googleapis.com/token";
const sendEndpoint = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const tokenResponse = z.object({
  access_token: z.string().max(8192).regex(/^[A-Za-z0-9._~+/-]+=*$/),
  expires_in: z.number().int().positive().max(86_400),
  token_type: z.string().toLowerCase().pipe(z.literal("bearer")),
});

export type GmailCredentials = {
  from: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

function base64Body(value: string): string {
  return Buffer.from(value, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function encodeMessage(from: string, message: EmailMessage) {
  const boundary = `taskflow-${randomUUID()}`;
  const subject = Buffer.from(message.subject, "utf8").toString("base64");
  const fromDomain = from.slice(from.lastIndexOf("@") + 1);
  const mime = [
    `From: TaskFlow <${from}>`,
    `To: <${message.to}>`,
    `Subject: =?UTF-8?B?${subject}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${message.id}@${fromDomain}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(message.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(message.html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

type AccessToken = { value: string; expiresAt: number };

export function createGmailTransport(
  credentials: GmailCredentials,
  { fetcher = fetch, timeoutMs = 5000, now = Date.now } = {},
): EmailTransport {
  let cached: AccessToken | null = null;
  let refreshing: Promise<AccessToken | null> | null = null;

  function post(url: string, headers: Record<string, string>, body: URLSearchParams | string) {
    return fetcher(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs), headers, body });
  }

  async function refreshAccessToken() {
    const startedAt = now();
    try {
      const response = await post(tokenEndpoint, { "Content-Type": "application/x-www-form-urlencoded" }, new URLSearchParams({
        grant_type: "refresh_token",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        refresh_token: credentials.refreshToken,
      }));
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        return null;
      }
      const input = tokenResponse.safeParse(await response.json());
      if (!input.success) return null;
      return { value: input.data.access_token, expiresAt: startedAt + input.data.expires_in * 1000 };
    } catch {
      return null;
    }
  }

  async function getAccessToken() {
    if (cached && cached.expiresAt > now() + 30_000) return cached;
    refreshing ??= refreshAccessToken().then((token) => {
      cached = token;
      refreshing = null;
      return token;
    });
    return refreshing;
  }

  function rejectToken(token: AccessToken) {
    if (cached === token) cached = null;
  }

  async function send(token: AccessToken, body: string) {
    try {
      const response = await post(sendEndpoint, {
        Authorization: `Bearer ${token.value}`,
        "Content-Type": "application/json",
      }, body);
      void response.body?.cancel().catch(() => undefined);
      if (response.ok) return "accepted";
      if (response.status === 401) return "unauthorized";
      if (response.status === 408 || response.status >= 500) return "uncertain";
      return "failed";
    } catch {
      return "uncertain";
    }
  }

  return async (message) => {
    const token = await getAccessToken();
    if (!token) return "failed";
    const body = JSON.stringify({ raw: encodeMessage(credentials.from, message) });
    const result = await send(token, body);
    if (result !== "unauthorized") return result;

    // An explicit 401 rejected the first send before Gmail could accept it.
    rejectToken(token);
    const renewed = await getAccessToken();
    if (!renewed) return "failed";
    const retried = await send(renewed, body);
    if (retried !== "unauthorized") return retried;
    rejectToken(renewed);
    return "failed";
  };
}
