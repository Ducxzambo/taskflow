import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import type { EmailRequest } from "../src/services/emailService.js";
import { actionTokenDigest } from "../src/services/authActionToken.js";
import { browserHeaders, issuedJwt } from "./sessionHttpFixture.js";

const resendPath = "/auth/email-verification/resend";
const confirmationPath = "/auth/email-verification/confirm";
const purpose = "EMAIL_VERIFICATION";
const password = "verified-account-password";

export async function verifyEmailHttp(app: Express, prisma: PrismaClient, adminToken: string) {
  // Use a separate peer address for this suite's rate-limit and login checks.
  const { emailService } = await import("../src/config/email.js");
  const originalSend = emailService.send;
  const mailbox: EmailRequest[] = [];
  const server = app.listen(0, "::1");
  let checks = 0;
  try {
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const port = address.port;
    async function call(path: string, method: string, body?: unknown, token?: string) {
      const response = await fetch(`http://[::1]:${port}/api${path}`, {
        method, signal: AbortSignal.timeout(8000),
        headers: { ...browserHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      checks++;
      return { status: response.status, data: response.status === 204 ? null : await response.json(), headers: response.headers };
    }
    const post = (path: string, body: unknown) => call(path, "POST", body);
    const setup = (token: string) => ({ token, fullName: "Verified Owner", password });
    const goodEmail = "verification_owner@example.test";
    const lockedEmail = "verification-locked@example.test";
    const actionWhere = { purpose, email: goodEmail } as const;
    const dummy = () => randomBytes(32).toString("base64url");
    const lockedUser = await prisma.user.create({
      data: { fullName: "Locked Fixture", email: lockedEmail, status: "LOCKED" },
    });
    await prisma.user.create({ data: { fullName: "Similar Address", email: "verificationxowner@example.test" } });

    const disabled = await post("/auth/register", { email: "verification-disabled@example.test" });
    assert.equal(disabled.status, 202);
    assert.equal(await prisma.user.count({ where: { email: "verification-disabled@example.test" } }), 0);
    assert.equal(await prisma.authActionToken.count({ where: { email: "verification-disabled@example.test" } }), 1);

    emailService.send = async (request) => { mailbox.push(request); return "accepted"; };
    const processStart = performance.now();
    const pending = await post("/auth/register", { email: ` ${goodEmail.toUpperCase()} ` });
    assert.ok(performance.now() - processStart >= 185);
    assert.equal(pending.status, 202);
    assert.equal(pending.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(pending.data, disabled.data);
    assert.deepEqual(Object.keys(pending.data).sort(), ["message", "success"]);
    assert.equal(await prisma.user.count({ where: { email: goodEmail } }), 0);
    assert.equal((await post("/auth/login", { email: goodEmail, password })).status, 401);
    assert.equal((await call("/auth/me", "GET", undefined, dummy())).status, 401);
    assert.equal((await post("/auth/register", { email: goodEmail, password, role: "ADMIN" })).status, 400);

    for (const email of ["PEER-ADMIN@example.test", lockedEmail]) {
      const duplicate = await post("/auth/register", { email });
      assert.equal(duplicate.status, 202);
      assert.deepEqual(duplicate.data, pending.data);
    }
    const unknownResend = await post(resendPath, { email: "verification-unknown@example.test" });
    assert.equal(unknownResend.status, 202);
    assert.deepEqual(unknownResend.data, pending.data);
    assert.equal(mailbox.length, 1);
    const first = mailbox[0].template;
    assert(first.kind === "verify-email");
    const firstRow = await prisma.authActionToken.findFirstOrThrow({ where: actionWhere });
    assert.equal(firstRow.userId, null);
    assert.equal(firstRow.digest, actionTokenDigest(purpose, first.token));
    assert.notEqual(firstRow.digest, first.token);
    assert.equal(firstRow.expiresAt.getTime() - firstRow.createdAt.getTime(), 30 * 60_000);

    const immediate = await post(resendPath, { email: goodEmail.toUpperCase() });
    assert.deepEqual(immediate.data, pending.data);
    assert.equal(mailbox.length, 1);
    await prisma.authActionToken.update({ where: { id: firstRow.id }, data: { createdAt: new Date(Date.now() - 64_000) } });
    assert.equal((await post(resendPath, { email: goodEmail })).status, 202);
    const second = mailbox[1].template;
    assert(second.kind === "verify-email");
    const expired = await prisma.authActionToken.update({
      where: { digest: actionTokenDigest(purpose, second.token) },
      data: { createdAt: new Date(Date.now() - 62_000), expiresAt: new Date(0) },
    });
    assert.equal((await post(resendPath, { email: goodEmail })).status, 202);
    const third = mailbox[2].template;
    assert(third.kind === "verify-email");
    await prisma.authActionToken.update({
      where: { digest: actionTokenDigest(purpose, third.token) }, data: { createdAt: new Date(Date.now() - 61_000) },
    });
    const capped = await post(resendPath, { email: goodEmail });
    assert.equal(capped.status, 202);
    assert.deepEqual(capped.data, pending.data);
    assert.equal(mailbox.length, 3);
    assert.equal(await prisma.authActionToken.count({ where: actionWhere }), 3);
    const ipCapped = await post(resendPath, { email: "unused@example.test" });
    assert.equal(ipCapped.status, 429);
    assert.ok(Number(ipCapped.headers.get("Retry-After")) > 0);

    const invalid = await post(confirmationPath, setup(dummy()));
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.code, "verification-invalid");
    const expiredResponse = await post(confirmationPath, setup(second.token));
    assert.equal(expiredResponse.status, 410);
    assert.equal(expiredResponse.data.code, "verification-expired");
    assert.equal((await call(confirmationPath, "GET")).status, 404);
    assert.equal((await post(confirmationPath, { ...setup(first.token), role: "ADMIN" })).status, 400);

    const resetToken = dummy();
    await prisma.authActionToken.create({
      data: {
        purpose: "PASSWORD_RESET", digest: actionTokenDigest("PASSWORD_RESET", resetToken),
        userId: lockedUser.id, email: lockedEmail, expiresAt: new Date(Date.now() + 600_000),
      },
    });
    assert.equal((await post(confirmationPath, setup(resetToken))).data.code, "verification-invalid");
    const overlapping = await Promise.all([
      post(confirmationPath, setup(first.token)), post(confirmationPath, setup(first.token)),
    ]);
    assert.deepEqual(overlapping.map((result) => result.status).sort(), [204, 409]);
    assert.equal(overlapping.find((result) => result.status === 409)?.data.code, "verification-used");
    assert.equal((await post(confirmationPath, setup(third.token))).data.code, "verification-invalid");
    assert.equal((await post(confirmationPath, setup(first.token))).data.code, "verification-used");
    const verified = await prisma.user.findUniqueOrThrow({ where: { email: goodEmail } });
    assert.equal(verified.role, "USER");
    assert.ok(verified.emailVerifiedAt);
    assert.equal(verified.fullName, "Verified Owner");
    assert.equal(await prisma.authSession.count({ where: { userId: verified.id } }), 0);
    assert.equal((await prisma.authActionToken.findUniqueOrThrow({ where: { id: expired.id } })).consumedAt, null);
    assert.ok((await prisma.authActionToken.findUniqueOrThrow({ where: { id: firstRow.id } })).consumedAt);

    const login = await post("/auth/login", { email: goodEmail, password });
    assert.equal(login.status, 200);
    const activeToken = issuedJwt(login.headers);
    const profile = await call("/users/me", "GET", undefined, activeToken);
    assert.equal(profile.data.data.emailVerifiedAt, verified.emailVerifiedAt?.toISOString());
    assert.equal((await call("/users/me", "PATCH", { fullName: "Tamper Attempt", emailVerifiedAt: null }, activeToken)).status, 400);
    assert.equal((await call(`/admin/users/${verified.id}/status`, "PATCH", { status: "LOCKED" }, adminToken)).status, 200);
    assert.equal((await post(confirmationPath, setup(first.token))).data.code, "verification-used");
    assert.equal((await post("/auth/login", { email: goodEmail, password })).status, 401);
    assert.equal((await call("/auth/me", "GET", undefined, activeToken)).status, 401);

    emailService.send = async () => "failed";
    const deliveryFailure = await post("/auth/register", { email: "verification-provider-failure@example.test" });
    assert.equal(deliveryFailure.status, 202);
    assert.deepEqual(deliveryFailure.data, pending.data);
    assert.equal(await prisma.user.count({ where: { email: "verification-provider-failure@example.test" } }), 0);
    assert.equal((await post("/auth/login", { email: "verification-provider-failure@example.test", password })).status, 401);

    let limited = false;
    for (let index = 0; index < 16; index++) {
      const attempt = await post(confirmationPath, setup(dummy()));
      if (attempt.status === 429) {
        limited = true;
        break;
      }
      assert.equal(attempt.status, 400);
    }
    assert.ok(limited);
    console.log(`${checks} email verification HTTP checks passed with an isolated mail transport.`);
    return checks;
  } finally {
    emailService.send = originalSend;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
