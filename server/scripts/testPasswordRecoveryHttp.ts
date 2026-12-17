import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import bcrypt from "bcrypt";
import { actionTokenDigest, createActionToken } from "../src/services/authActionToken.js";
import type { EmailRequest } from "../src/services/emailService.js";
import { browserHeaders, issuedCookie, issuedJwt } from "./sessionHttpFixture.js";

const forgot = "/auth/forgot-password";
const reset = "/auth/reset-password";
const purpose = "PASSWORD_RESET";
const oldPassword = "password-before-recovery";
const newPassword = "password-after-recovery";
const validEmail = "recovery_owner@example.test";

export async function verifyPasswordRecoveryHttp(app: Express, primaryApi: string, prisma: PrismaClient, adminToken: string) {
  const { emailService } = await import("../src/config/email.js");
  const originalSend = emailService.send;
  const mailbox: EmailRequest[] = [];
  const server = app.listen(0, "::1");
  let checks = 0;

  try {
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const base = `http://[::1]:${address.port}/api`;
    async function call(path: string, method: string, body?: unknown, token?: string, api = base, cookie?: string) {
      const response = await fetch(api + path, {
        method, signal: AbortSignal.timeout(8_000),
        headers: { ...browserHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      checks++;
      return { status: response.status, data: response.status === 204 ? null : await response.json(), headers: response.headers };
    }
    const post = (path: string, body: unknown) => call(path, "POST", body);
    const requestLink = (email: string) => post(forgot, { email });
    const submit = (token: string) => post(reset, { token, newPassword });
    const fakeToken = () => randomBytes(32).toString("base64url");
    const passwordHash = await bcrypt.hash(oldPassword, 4);
    const createUser = (email: string, extra: { passwordHash?: string | null; status?: "LOCKED"; emailVerifiedAt?: Date | null; googleSubject?: string } = {}) => (
      prisma.user.create({ data: { email, fullName: "Recovery Fixture", passwordHash, emailVerifiedAt: new Date(), ...extra } })
    );
    const owner = await createUser(validEmail);
    const locked = await createUser("recovery-locked@example.test", { status: "LOCKED" });
    const google = await createUser("recovery-google@example.test", { passwordHash: null, googleSubject: "recovery-google-fixture" });
    const legacy = await createUser("recovery-legacy@example.test", { emailVerifiedAt: null });
    const disabled = await createUser("recovery-disabled@example.test");
    const willLock = await createUser("recovery-then-lock@example.test");
    const changedNormally = await createUser("recovery-then-change@example.test");
    const failedDelivery = await createUser("recovery-delivery-failed@example.test");

    async function seedToken(
      userId: number | null, email: string, tokenPurpose: "PASSWORD_RESET" | "EMAIL_VERIFICATION" = purpose,
      expiresAt = new Date(Date.now() + 15 * 60_000),
    ) {
      const { token, digest } = createActionToken(tokenPurpose);
      await prisma.authActionToken.create({ data: { digest, purpose: tokenPurpose, userId, email, expiresAt } });
      return token;
    }
    async function logIn(email: string, password: string) {
      const result = await post("/auth/login", { email, password });
      assert.equal(result.status, 200);
      return issuedJwt(result.headers);
    }
    function capturedToken(email: string) {
      const message = mailbox.filter((entry) => entry.to === email && entry.template.kind === "reset-password").at(-1);
      assert(message?.template.kind === "reset-password");
      return message.template.token;
    }

    const disabledResult = await requestLink(disabled.email);
    assert.equal(disabledResult.status, 202);
    const generic = disabledResult.data;
    assert.deepEqual(generic, { success: true, message: "Password recovery request accepted" });
    assert.equal(await prisma.authActionToken.count({ where: { purpose, userId: disabled.id } }), 1);

    emailService.send = async (message) => { mailbox.push(message); return "accepted"; };
    for (const address of ["recovery-unknown@example.test", locked.email, google.email, legacy.email]) {
      const started = performance.now();
      const result = await requestLink(address);
      assert.ok(performance.now() - started >= 185, "Generic result uses a common response floor");
      assert.equal(result.status, 202);
      assert.deepEqual(result.data, generic);
    }
    assert.equal(mailbox.length, 0);
    assert.equal(await prisma.authActionToken.count({ where: { purpose, userId: { in: [locked.id, google.id, legacy.id] } } }), 0);

    const issued = await requestLink(` ${owner.email.toUpperCase()} `);
    assert.equal(issued.status, 202);
    assert.equal(issued.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(issued.data, generic);
    const token = capturedToken(owner.email);
    const digest = actionTokenDigest(purpose, token);
    const firstRow = await prisma.authActionToken.findUniqueOrThrow({ where: { digest } });
    assert.equal(firstRow.userId, owner.id);
    assert.equal(firstRow.expiresAt.getTime() - firstRow.createdAt.getTime(), 15 * 60_000);
    assert.equal(await prisma.authActionToken.findUnique({ where: { digest: token } }), null);
    const duringCooldown = await requestLink(owner.email);
    assert.deepEqual(duringCooldown.data, generic);
    assert.equal(mailbox.length, 1);

    await prisma.authActionToken.update({ where: { digest }, data: { createdAt: new Date(Date.now() - 64_000) } });
    const overlappingRequests = await Promise.all([requestLink(owner.email), requestLink(owner.email.toUpperCase())]);
    assert.ok(overlappingRequests.every(({ status }) => status === 202));
    assert.equal(mailbox.length, 2, "Only one simultaneous request issues a replacement");
    const sibling = capturedToken(owner.email);
    assert.notEqual(sibling, token);
    await prisma.authActionToken.update({
      where: { digest: actionTokenDigest(purpose, sibling) }, data: { createdAt: new Date(Date.now() - 62_000) },
    });
    const third = await seedToken(owner.id, owner.email);
    await prisma.authActionToken.update({
      where: { digest: actionTokenDigest(purpose, third) }, data: { createdAt: new Date(Date.now() - 61_000) },
    });
    const capped = await requestLink(owner.email);
    assert.deepEqual(capped.data, generic);
    assert.equal(mailbox.length, 2);
    const ipLimited = await requestLink("recovery-ip-limit@example.test");
    assert.equal(ipLimited.status, 429);
    assert.ok(Number(ipLimited.headers.get("Retry-After")) > 0);

    const invalid = await submit(fakeToken());
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.code, "reset-invalid");
    const expiry = await submit(await seedToken(owner.id, owner.email, purpose, new Date(0)));
    assert.equal(expiry.status, 410);
    assert.equal(expiry.data.code, "reset-expired");
    const verification = await seedToken(null, owner.email, "EMAIL_VERIFICATION");
    assert.equal((await submit(verification)).data.code, "reset-invalid");
    assert.equal((await call(reset, "GET")).status, 404);
    assert.equal((await post(reset, { token, newPassword, role: "ADMIN" })).status, 400);
    assert.equal((await post(reset, { token, newPassword: "ấ".repeat(25) })).status, 400);
    assert.equal((await submit(await seedToken(google.id, google.email))).data.code, "reset-invalid");
    assert.equal((await submit(await seedToken(locked.id, locked.email))).data.code, "reset-invalid");
    assert.equal((await submit(await seedToken(owner.id, locked.email))).data.code, "reset-invalid");

    const firstLogin = await post("/auth/login", { email: owner.email, password: oldPassword });
    assert.equal(firstLogin.status, 200);
    const firstSession = issuedCookie(firstLogin.headers).split(";", 1)[0];
    const secondSession = await logIn(owner.email, oldPassword);
    // A rejected completion email must not affect the committed reset.
    emailService.send = async (message) => { mailbox.push(message); throw new Error("Fixture mail failure"); };
    const overlapping = await Promise.all([submit(token), submit(token)]);
    assert.deepEqual(overlapping.map(({ status }) => status).sort(), [204, 409]);
    const success = overlapping.find(({ status }) => status === 204);
    assert(success && !success.headers.has("Set-Cookie") && success.data === null);
    assert.equal(overlapping.find(({ status }) => status === 409)?.data.code, "reset-used");
    assert.equal(mailbox.filter(({ template, to }) => template.kind === "password-reset-complete" && to === owner.email).length, 1);
    assert.ok((await prisma.authActionToken.findUniqueOrThrow({ where: { digest } })).consumedAt);
    const revoked = await prisma.authActionToken.findUniqueOrThrow({ where: { digest: actionTokenDigest(purpose, sibling) } });
    assert.ok(revoked.revokedAt && !revoked.consumedAt);
    assert.equal((await submit(sibling)).data.code, "reset-invalid");
    assert.equal((await submit(token)).data.code, "reset-used");
    assert.equal((await call("/auth/me", "GET", undefined, undefined, base, firstSession)).status, 401);
    assert.equal((await call("/projects", "GET", undefined, secondSession)).status, 401);
    assert.equal(await prisma.authSession.count({ where: { userId: owner.id, revokedAt: null } }), 0);
    assert.equal((await post("/auth/login", { email: owner.email, password: oldPassword })).status, 401);
    const newSession = await logIn(owner.email, newPassword);
    const signedIn = await call("/auth/me", "GET", undefined, newSession);
    assert.equal(signedIn.data.data.role, "USER");
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: google.id } })).passwordHash, null);

    const lockLink = await seedToken(willLock.id, willLock.email);
    const lockPath = `/admin/users/${willLock.id}/status`;
    assert.equal((await call(lockPath, "PATCH", { status: "LOCKED" }, adminToken)).status, 200);
    assert.equal((await call(lockPath, "PATCH", { status: "ACTIVE" }, adminToken)).status, 200);
    const revokedByLock = await prisma.authActionToken.findUniqueOrThrow({ where: { digest: actionTokenDigest(purpose, lockLink) } });
    assert.ok(revokedByLock.revokedAt);

    const normalLink = await seedToken(changedNormally.id, changedNormally.email);
    const normalSession = await logIn(changedNormally.email, oldPassword);
    const normalChange = await call("/users/me/password", "PATCH", { currentPassword: oldPassword, newPassword }, normalSession);
    assert.equal(normalChange.status, 204);
    const revokedByChange = await prisma.authActionToken.findUniqueOrThrow({ where: { digest: actionTokenDigest(purpose, normalLink) } });
    assert.ok(revokedByChange.revokedAt);

    // The primary listener has a separate IP quota from the IPv6 checks above.
    const failedRequest = await call(forgot, "POST", { email: failedDelivery.email }, undefined, primaryApi);
    assert.equal(failedRequest.status, 202);
    assert.deepEqual(failedRequest.data, generic);
    assert.equal(await prisma.authActionToken.count({ where: { purpose, userId: failedDelivery.id } }), 1);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: failedDelivery.id } })).passwordHash, passwordHash);

    let confirmLimited = false;
    for (let index = 0; index < 16; index++) {
      const attempt = await submit(fakeToken());
      if (attempt.status === 429) {
        assert.ok(Number(attempt.headers.get("Retry-After")) > 0);
        confirmLimited = true;
        break;
      }
      assert.equal(attempt.status, 400);
    }
    assert.ok(confirmLimited);

    console.log(`${checks} password recovery HTTP checks passed with simulated mail.`);
    return checks;
  } finally {
    emailService.send = originalSend;
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
