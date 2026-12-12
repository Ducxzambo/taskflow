import assert from "node:assert/strict";
import { test } from "node:test";
import { configureEmail } from "../src/config/email.js";
import { createEmailService, type EmailDeliveryResult, type EmailMessage, type EmailRequest } from "../src/services/emailService.js";
import { createGmailTransport, type GmailCredentials } from "../src/services/gmailTransport.js";

const clientUrl = "https://taskflow.example.test";
const recipient = "recipient@example.test";
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const sendEndpoint = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const credentials: GmailCredentials = {
  from: "taskflow@example.test",
  clientId: "fixture-mail-client",
  clientSecret: "fixture-mail-secret",
  refreshToken: "fixture-mail-refresh",
};
const sampleToken = "fixture_reset_token_ABCDEFGHIJKLMNOPQRSTUVWXYZ1";
const sampleRequest: EmailRequest = { eventId: "account:1:change", to: recipient, template: { kind: "password-changed" } };
const sampleMessage: EmailMessage = {
  id: "fixture-message",
  to: recipient,
  subject: "Thông báo bảo mật TaskFlow",
  text: "Mật khẩu đã được cập nhật.",
  html: '<html lang="vi"><p>Mật khẩu đã được cập nhật.</p></html>',
};

function googleToken(call: number) {
  return Response.json({ access_token: `fixture_access_${call}`, expires_in: 3600, token_type: "Bearer" });
}

test("sender setup is opt-in and uses only separate Gmail credentials", async () => {
  const disabled = configureEmail({ EMAIL_TRANSPORT: "disabled", GOOGLE_CLIENT_ID: "sign-in" });
  assert.equal(disabled.sender, null);
  assert.equal(await disabled.service.send(sampleRequest), "disabled");
  const incomplete = configureEmail({
    EMAIL_TRANSPORT: "gmail",
    GMAIL_FROM_EMAIL: credentials.from,
    GOOGLE_CLIENT_ID: "sign-in",
    GOOGLE_CLIENT_SECRET: "sign-in-secret",
  });
  assert.equal(incomplete.sender, null);
  const configured = configureEmail({
    EMAIL_TRANSPORT: "gmail",
    GMAIL_FROM_EMAIL: credentials.from,
    GMAIL_CLIENT_ID: credentials.clientId,
    GMAIL_CLIENT_SECRET: credentials.clientSecret,
    GMAIL_REFRESH_TOKEN: credentials.refreshToken,
  });
  assert.equal(configured.sender, credentials.from);
});

test("a broken diagnostics sink cannot mask a delivery result or break subsequent sends", async () => {
  const service = createEmailService({
    clientUrl,
    transport: async () => "failed",
    report: () => { throw new Error("Fixture log sink unavailable"); },
  });
  assert.equal(await service.send(sampleRequest), "failed");
  assert.equal(await service.send({ ...sampleRequest, to: "invalid" }), "invalid");
  assert.equal(await service.send({ ...sampleRequest, eventId: "another-event" }), "failed");
});

test("Vietnamese verification and reset templates use fixed links and keep tokens in URL fragments", async () => {
  const messages: EmailMessage[] = [];
  const service = createEmailService({ clientUrl, transport: async (message) => { messages.push(message); return "accepted"; } });
  assert.equal(await service.send({ ...sampleRequest, template: { kind: "verify-email", token: sampleToken } }), "accepted");
  assert.equal(await service.send({ ...sampleRequest, template: { kind: "reset-password", token: sampleToken } }), "accepted");
  assert.equal(messages[0].subject, "Xác minh email TaskFlow");
  assert.equal(messages[1].subject, "Đặt lại mật khẩu TaskFlow");
  for (const [index, route] of ["/verify-email", "/reset-password"].entries()) {
    const link = `${clientUrl}${route}#token=${sampleToken}`;
    assert.ok(messages[index].text.includes(link));
    assert.ok(messages[index].html.includes(`href="${link}"`));
    assert.ok(!messages[index].subject.includes(sampleToken));
  }
});

test("the password reset completion notice confirms session revocation without a link", async () => {
  const messages: EmailMessage[] = [];
  const service = createEmailService({ clientUrl, transport: async (message) => { messages.push(message); return "accepted"; } });
  assert.equal(await service.send({ ...sampleRequest, template: { kind: "password-reset-complete" } }), "accepted");
  assert.equal(messages[0].subject, "Đã đặt lại mật khẩu TaskFlow");
  assert.match(messages[0].text, /phiên đăng nhập cũ đã bị thu hồi/);
  assert.doesNotMatch(messages[0].html, /href=|#token=/);
});

test("task and account templates escape dynamic HTML and avoid unauthorized deep links", async () => {
  const messages: EmailMessage[] = [];
  const service = createEmailService({ clientUrl, transport: async (message) => { messages.push(message); return "accepted"; } });
  const taskTitle = '<img src=x onerror="alert(1)"> & test';
  await service.send({ ...sampleRequest, template: { kind: "task-assigned", taskTitle } });
  await service.send({ ...sampleRequest, template: { kind: "task-cancelled", taskTitle } });
  await service.send({ ...sampleRequest, template: { kind: "account-security", event: "sessions-revoked" } });
  assert.equal(messages.length, 3);
  assert.ok(messages[0].text.includes(taskTitle));
  assert.ok(messages[0].html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; test"));
  assert.ok(!messages[0].html.includes("<img"));
  assert.ok(messages[0].html.includes(`href="${clientUrl}/tasks/me"`));
  assert.ok(!messages[1].html.includes("href="));
  assert.ok(messages[2].text.includes("đã bị thu hồi"));
});

test("invalid recipients, action tokens and unsafe origins fail before reaching transport", async () => {
  let sends = 0;
  const failures: unknown[] = [];
  const options = {
    clientUrl,
    transport: async () => { sends++; return "accepted" as const; },
    report: (failure: unknown) => failures.push(failure),
  };
  const service = createEmailService(options);
  assert.equal(await service.send({ ...sampleRequest, to: `${recipient}\r\nBcc: other@example.test` }), "invalid");
  assert.equal(await service.send({ ...sampleRequest, template: { kind: "reset-password", token: "http://other.test" } }), "invalid");
  const invalidOrigin = createEmailService({ ...options, clientUrl: "http://taskflow.example.test" });
  assert.equal(await invalidOrigin.send(sampleRequest), "invalid");
  assert.equal(sends, 0);
  assert.deepEqual(failures, [{ status: "invalid" }, { status: "invalid" }, { status: "invalid" }]);

  const local = createEmailService({ ...options, clientUrl: "http://localhost:5173" });
  assert.equal(await local.send(sampleRequest), "accepted");
  assert.equal(sends, 1);
});

test("the same event and recipient share a concurrent result and are deduplicated for one hour", async () => {
  let time = 1000;
  let sends = 0;
  const messages: EmailMessage[] = [];
  const service = createEmailService({
    clientUrl, now: () => time,
    transport: async (message) => { sends++; messages.push(message); return "accepted"; },
  });
  const first = service.send(sampleRequest);
  assert.equal(service.send({ ...sampleRequest, to: recipient.toUpperCase() }), first);
  assert.equal(await first, "accepted");
  assert.equal(await service.send(sampleRequest), "accepted");
  assert.equal(sends, 1);
  assert.equal(await service.send({ ...sampleRequest, eventId: "account:1:another-change" }), "accepted");
  assert.equal(await service.send({ ...sampleRequest, to: "another@example.test" }), "accepted");
  time += 3_600_000;
  assert.equal(await service.send(sampleRequest), "accepted");
  assert.equal(sends, 4);
  assert.equal(messages[0].id, messages[3].id);
  assert.ok(!messages[0].id.includes(recipient));
});

test("the queue limits active requests and returns busy when its capacity is reached", async () => {
  const finish: Array<() => void> = [];
  const failures: unknown[] = [];
  const service = createEmailService({
    clientUrl,
    transport: () => new Promise((resolve) => finish.push(() => resolve("accepted"))),
    report: (failure) => failures.push(failure),
  });
  const results: Array<Promise<EmailDeliveryResult>> = [];
  for (let index = 0; index < 16; index++) {
    results.push(service.send({ ...sampleRequest, eventId: `event:${index}` }));
  }
  assert.equal(finish.length, 4);
  assert.equal(await service.send(sampleRequest), "busy");
  for (let round = 0; round < 4; round++) {
    assert.equal(finish.length, 4);
    finish.splice(0).forEach((complete) => complete());
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(await Promise.all(results), Array.from({ length: 16 }, () => "accepted"));
  assert.deepEqual(failures, [{ kind: "password-changed", status: "busy" }]);
});

test("a definite failure may be retried explicitly, while ambiguous delivery is suppressed and logs stay safe", async () => {
  let sends = 0;
  const failures: unknown[] = [];
  const service = createEmailService({
    clientUrl,
    transport: async () => {
      sends++;
      if (sends === 1) return "failed";
      throw new Error(`Sensitive request information ${recipient} ${sampleToken}`);
    },
    report: (failure) => failures.push(failure),
  });
  assert.equal(await service.send(sampleRequest), "failed");
  assert.equal(await service.send(sampleRequest), "uncertain");
  assert.equal(await service.send(sampleRequest), "uncertain");
  assert.equal(sends, 2);
  assert.deepEqual(failures, [
    { kind: "password-changed", status: "failed" },
    { kind: "password-changed", status: "uncertain" },
  ]);
});

test("Gmail sends base64url multipart MIME and shares an OAuth refresh across concurrent messages", async () => {
  let refreshes = 0;
  let sends = 0;
  const transport = createGmailTransport(credentials, { fetcher: async (url, init) => {
    assert.equal(init?.method, "POST");
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    if (url === tokenEndpoint) {
      refreshes++;
      const body = new URLSearchParams(init?.body as URLSearchParams);
      assert.equal(body.get("grant_type"), "refresh_token");
      assert.equal(body.get("client_id"), credentials.clientId);
      assert.equal(body.get("client_secret"), credentials.clientSecret);
      assert.equal(body.get("refresh_token"), credentials.refreshToken);
      return googleToken(refreshes);
    }
    assert.equal(url, sendEndpoint);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer fixture_access_1");
    sends++;
    const { raw } = JSON.parse(String(init?.body));
    assert.match(raw, /^[A-Za-z0-9_-]+$/);
    const mime = Buffer.from(raw, "base64url").toString("utf8");
    assert.match(mime, /From: TaskFlow <taskflow@example\.test>\r\nTo: <recipient@example\.test>/);
    assert.match(mime, /Message-ID: <fixture-message@example\.test>/);
    assert.match(mime, /Content-Type: multipart\/alternative/);
    const subject = mime.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)?.[1];
    assert.equal(Buffer.from(subject ?? "", "base64").toString("utf8"), sampleMessage.subject);
    const parts = [...mime.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)\r\n--/g)];
    assert.deepEqual(parts.map((part) => Buffer.from(part[1], "base64").toString("utf8")), [sampleMessage.text, sampleMessage.html]);
    return Response.json({ id: "fixture-gmail-message" });
  } });
  assert.deepEqual(await Promise.all([transport(sampleMessage), transport(sampleMessage)]), ["accepted", "accepted"]);
  assert.equal(refreshes, 1);
  assert.equal(sends, 2);
});

test("expired OAuth tokens are refreshed and a rejected Gmail token allows only one retry", async () => {
  let now = 0;
  let refreshes = 0;
  const sentWith: Array<string | null> = [];
  const bodies: unknown[] = [];
  const transport = createGmailTransport(credentials, { now: () => now, fetcher: async (url, init) => {
    if (url === tokenEndpoint) return googleToken(++refreshes);
    const authorization = new Headers(init?.headers).get("authorization");
    sentWith.push(authorization);
    bodies.push(init?.body);
    return new Response(null, { status: authorization === "Bearer fixture_access_2" ? 401 : 200 });
  } });
  assert.equal(await transport(sampleMessage), "accepted");
  now += 3_600_000;
  assert.equal(await transport(sampleMessage), "accepted");
  assert.deepEqual(sentWith, ["Bearer fixture_access_1", "Bearer fixture_access_2", "Bearer fixture_access_3"]);
  assert.equal(bodies[1], bodies[2]);
  assert.equal(refreshes, 3);
});

test("Gmail rejection, timeout and ambiguous HTTP failure terminate without blind resends", async () => {
  for (const [status, expected, expectedAttempts] of [[401, "failed", 2], [429, "failed", 1], [503, "uncertain", 1], [0, "uncertain", 1]] as const) {
    let refreshes = 0;
    let sends = 0;
    const transport = createGmailTransport(credentials, { timeoutMs: 10, fetcher: async (url, init) => {
      if (url === tokenEndpoint) return googleToken(++refreshes);
      sends++;
      if (status) return new Response(null, { status });
      return new Promise((_resolve, reject) => {
        const keepAlive = setTimeout(() => reject(new Error("Abort signal did not fire")), 500);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          reject(init.signal?.reason);
        }, { once: true });
      });
    } });
    assert.equal(await transport(sampleMessage), expected);
    assert.equal(sends, expectedAttempts);
  }
});

test("invalid or rejected token responses never reach the Gmail send endpoint", async () => {
  for (const response of [new Response(null, { status: 400 }), Response.json({ access_token: "invalid\r\nheader", expires_in: 10, token_type: "Bearer" })]) {
    const requested: string[] = [];
    const transport = createGmailTransport(credentials, { fetcher: async (url) => {
      requested.push(String(url));
      return response;
    } });
    assert.equal(await transport(sampleMessage), "failed");
    assert.deepEqual(requested, [tokenEndpoint]);
  }
});
