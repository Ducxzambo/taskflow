import assert from "node:assert/strict";
import { once } from "node:events";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createEmailService, type EmailMessage, type EmailRequest } from "../src/services/emailService.js";
import { browserHeaders, issuedJwt } from "./sessionHttpFixture.js";

const password = "security-mail-initial-password";
const newPassword = "security-mail-updated-password";
const sessionsPath = "/auth/sessions";
const passwordPath = "/users/me/password";

export async function verifySecurityMailHttp(app: Express, prisma: PrismaClient) {
  const { emailService } = await import("../src/config/email.js");
  const { issueAuthSession } = await import("../src/services/authSessionService.js");
  const { InvalidCredentialsError, loginUser } = await import("../src/services/authService.js");
  const originalSend = emailService.send;
  const requests: EmailRequest[] = [];
  const messages: EmailMessage[] = [];
  const diagnostics: { kind?: EmailRequest["template"]["kind"]; status: string }[] = [];
  let releaseMail = () => {};
  let pendingDelivery = new Promise<void>((resolve) => { releaseMail = resolve; });
  let failDelivery = false;
  const transport = createEmailService({
    clientUrl: "https://taskflow.example.test",
    transport: async (message) => {
      messages.push(message);
      if (failDelivery) throw new Error("Fixture Gmail delivery failed");
      await pendingDelivery;
      return "accepted";
    },
    report: (failure) => diagnostics.push(failure),
  });

  const server = app.listen(0, "::1");
  let checks = 0;
  try {
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const api = `http://[::1]:${address.port}/api`;
    async function request(path: string, method: string, token?: string, body?: unknown) {
      const response = await fetch(api + path, {
        method, signal: AbortSignal.timeout(8_000),
        headers: { ...browserHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      checks++;
      return { status: response.status, body: response.status === 204 ? undefined : await response.json(), headers: response.headers };
    }

    function sid(token: string) {
      const payload = jwt.decode(token);
      assert(payload && typeof payload === "object" && typeof payload.sid === "string");
      return payload.sid;
    }

    async function issue(userId: number) {
      const session = await issueAuthSession(userId);
      assert(session);
      return session.token;
    }

    function expectNotice(to: string, eventId: string, template: EmailRequest["template"]) {
      assert.deepEqual(requests.filter((entry) => entry.eventId === eventId), [{ to, eventId, template }]);
    }

    const passwordHash = await bcrypt.hash(password, 4);
    const owner = await prisma.user.create({
      data: { fullName: "Security Mail Owner", email: "security-mail-owner@example.test", passwordHash, emailVerifiedAt: new Date() },
    });
    const legacy = await prisma.user.create({
      data: { fullName: "Security Mail Legacy", email: "security-mail-legacy@example.test", passwordHash },
    });
    const locked = await prisma.user.create({
      data: {
        fullName: "Security Mail Locked", email: "security-mail-locked@example.test", passwordHash,
        emailVerifiedAt: new Date(), status: "LOCKED",
      },
    });

    emailService.send = (notice) => {
      requests.push(notice);
      return transport.send(notice);
    };
    await assert.rejects(loginUser({ email: owner.email, password: "incorrect-fixture" }), InvalidCredentialsError);
    await assert.rejects(loginUser({ email: locked.email, password }), InvalidCredentialsError);
    const legacySession = await issue(legacy.id);
    assert.equal((await request("/auth/logout", "POST", legacySession)).status, 204);
    assert.equal(requests.length, 0);

    const login = await request("/auth/login", "POST", undefined, { email: owner.email, password });
    assert.equal(login.status, 200, "Login must finish while mail delivery is pending");
    assert.deepEqual(Object.keys(login.body.data.user).sort(), ["email", "fullName", "id", "role", "status"]);
    const firstSession = issuedJwt(login.headers);
    assert.equal(await prisma.authSession.count({ where: { id: sid(firstSession), userId: owner.id } }), 1);
    expectNotice(owner.email, `sign-in:${sid(firstSession)}`, { kind: "account-security", event: "new-sign-in" });
    assert.equal(messages.length, 1);
    const duplicate = transport.send(requests[0]);
    releaseMail();
    assert.equal(await duplicate, "accepted");
    assert.equal(messages.length, 1, "A repeated delivery event must use the existing deduplication key");

    assert.equal((await request("/auth/me", "GET", firstSession)).status, 200);
    assert.equal((await request(sessionsPath, "GET", firstSession)).status, 200);
    assert.equal(requests.length, 1, "Read requests must not publish sign-in notices");

    const foreignSession = await issue(legacy.id);
    assert.equal((await request(`${sessionsPath}/${sid(foreignSession)}`, "DELETE", firstSession)).status, 404);
    assert.equal((await request("/auth/me", "GET", foreignSession)).status, 200);
    const expiredSession = await issue(owner.id);
    await prisma.authSession.update({ where: { id: sid(expiredSession) }, data: { expiresAt: new Date(0) } });
    const beforeExpired = requests.length;
    assert.equal((await request(`${sessionsPath}/${sid(expiredSession)}`, "DELETE", firstSession)).status, 204);
    assert.equal(requests.length, beforeExpired);

    const target = await issue(owner.id);
    const targetPath = `${sessionsPath}/${sid(target)}`;
    pendingDelivery = new Promise<void>((resolve) => { releaseMail = resolve; });
    const deletes = await Promise.all([request(targetPath, "DELETE", firstSession), request(targetPath, "DELETE", firstSession)]);
    assert.deepEqual(deletes.map(({ status }) => status), [204, 204]);
    // The revocations must have released the account lock even while the mail transport is stalled.
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM users WHERE id = ${owner.id} FOR UPDATE NOWAIT`;
    });
    assert.equal((await request("/auth/me", "GET", target)).status, 401);
    assert.equal((await request("/auth/me", "GET", firstSession)).status, 200);
    expectNotice(owner.email, `session-revoked:${sid(target)}`, { kind: "account-security", event: "sessions-revoked" });
    releaseMail();

    const logoutSession = await issue(owner.id);
    failDelivery = true;
    assert.equal((await request("/auth/logout", "POST", logoutSession)).status, 204, "Mail errors must not undo logout");
    assert.equal((await request("/auth/logout", "POST", logoutSession)).status, 401);
    assert.equal((await request("/auth/me", "GET", logoutSession)).status, 401);
    expectNotice(owner.email, `session-revoked:${sid(logoutSession)}`, { kind: "account-security", event: "sessions-revoked" });
    failDelivery = false;

    const otherSession = await issue(owner.id);
    const beforeBulk = requests.length;
    const bulk = await Promise.all([request(sessionsPath, "DELETE", firstSession), request(sessionsPath, "DELETE", firstSession)]);
    assert.deepEqual(bulk.map(({ status }) => status).sort(), [204, 401]);
    assert.equal((await request("/auth/me", "GET", otherSession)).status, 401);
    assert.equal((await request("/auth/me", "GET", firstSession)).status, 401);
    assert.equal(requests.length, beforeBulk + 1, "Bulk revocation emits one notice for the whole operation");
    expectNotice(owner.email, `all-sessions-revoked:${sid(firstSession)}`, { kind: "account-security", event: "sessions-revoked" });

    failDelivery = true;
    const passwordSession = await issue(owner.id);
    const secondPasswordSession = await issue(owner.id);
    const beforeChange = requests.length;
    assert.equal((await request(passwordPath, "PATCH", passwordSession, { currentPassword: "incorrect-fixture", newPassword })).status, 400);
    assert.equal((await request(passwordPath, "PATCH", passwordSession, { currentPassword: password, newPassword: password })).status, 400);
    assert.equal(requests.length, beforeChange, "Failed password updates must not generate alerts");
    const changeBody = { currentPassword: password, newPassword };
    const changes = await Promise.all([
      request(passwordPath, "PATCH", passwordSession, changeBody),
      request(passwordPath, "PATCH", passwordSession, changeBody),
    ]);
    assert.equal(changes.filter(({ status }) => status === 204).length, 1);
    assert.ok(changes.some(({ status }) => status === 409 || status === 401));
    assert.equal(requests.length, beforeChange + 1, "Password change emits only the password notice");
    expectNotice(owner.email, `password-changed:${sid(passwordSession)}`, { kind: "password-changed" });
    const changed = await prisma.user.findUniqueOrThrow({ where: { id: owner.id }, select: { passwordHash: true } });
    assert.ok(changed.passwordHash && await bcrypt.compare(newPassword, changed.passwordHash));
    assert.equal((await request("/auth/me", "GET", passwordSession)).status, 401);
    assert.equal((await request("/auth/me", "GET", secondPasswordSession)).status, 401);

    assert.equal(requests.filter(({ to }) => to !== owner.email).length, 0);
    assert.deepEqual(diagnostics.filter(({ kind }) => kind === "password-changed"), [
      { kind: "password-changed", status: "uncertain" },
    ]);
    for (const message of messages) {
      assert.equal(message.to, owner.email);
      const content = message.text + message.html;
      for (const value of [firstSession, passwordSession, sid(firstSession), sid(target), password, newPassword]) {
        assert.ok(!content.includes(value), "Security notices exclude credentials and session identifiers");
      }
    }
    assert.ok(messages.some(({ subject }) => subject === "Mật khẩu TaskFlow đã đổi"));
    console.log(`${checks} security mail HTTP checks passed with captured messages and a failing transport.`);
    return checks;
  } finally {
    releaseMail();
    emailService.send = originalSend;
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
