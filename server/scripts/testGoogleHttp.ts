import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import type { EmailRequest } from "../src/services/emailService.js";
import { browserHeaders, issuedCookie, issuedJwt } from "./sessionHttpFixture.js";

const issuer = "https://accounts.google.com";
const tokenUrl = "https://oauth2.googleapis.com/token";
const keysUrl = "https://www.googleapis.com/oauth2/v3/certs";
const clientId = "taskflow-google-qa.apps.googleusercontent.com";
const clientSecret = "google-qa-fixture";
export function configureGoogleFixture(origin = "https://taskflow.example.test") {
  process.env.CLIENT_URL = origin;
  process.env.GOOGLE_CLIENT_ID = clientId;
  process.env.GOOGLE_CLIENT_SECRET = clientSecret;
}

export async function verifyGoogleHttp(base: string, prisma: PrismaClient, adminToken: string) {
  const origin = process.env.CLIENT_URL!;
  const redirectUri = origin + "/auth/google/callback";
  const { emailService } = await import("../src/config/email.js");
  const originalSend = emailService.send;
  const notices: EmailRequest[] = [];
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const foreignKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const fakeCodes = new Map<string, { challenge: string; idToken: string }>();
  const realFetch = globalThis.fetch;
  let exchanges = 0;
  globalThis.fetch = async (input, init) => {
    if (input === issuer + "/.well-known/openid-configuration") {
      return Response.json({ issuer, authorization_endpoint: issuer + "/o/oauth2/v2/auth", token_endpoint: tokenUrl, jwks_uri: keysUrl }, { headers: { "Cache-Control": "max-age=60" } });
    }
    if (input === keysUrl) {
      return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "qa-key", use: "sig", alg: "RS256" }] }, { headers: { "Cache-Control": "max-age=60" } });
    }
    if (input === tokenUrl) {
      exchanges++;
      assert.equal(init?.method, "POST");
      assert(init?.body instanceof URLSearchParams);
      const form = init.body;
      assert.equal(form.get("client_id"), clientId);
      assert.equal(form.get("client_secret"), clientSecret);
      assert.equal(form.get("redirect_uri"), redirectUri);
      assert.equal(form.get("grant_type"), "authorization_code");
      const code = form.get("code") ?? "";
      const expected = fakeCodes.get(code);
      if (!expected || createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") !== expected.challenge) {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      fakeCodes.delete(code);
      return Response.json({ id_token: expected.idToken });
    }
    return realFetch(input, init);
  };

  let checks = 0;
  async function api(path: string, status: number, method = "GET", options: { body?: unknown; cookie?: string; token?: string; requestOrigin?: string } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...browserHeaders(options.requestOrigin ?? origin),
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.cookie ? { Cookie: options.cookie } : {}),
        ...(options.token ? { Authorization: "Bearer " + options.token } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    checks++;
    return { response, body: status === 204 ? undefined : await response.json() };
  }

  const identity = { email: "google-qa@example.test", sub: "qa-google-subject", name: "Google QA" };
  async function start(claims: Record<string, unknown> = {}, key = privateKey) {
    const started = await api("/auth/google/start", 200, "POST");
    const authorization = new URL(started.body.data.authorizationUrl);
    const params = authorization.searchParams;
    assert.equal(authorization.origin, issuer);
    assert.equal(params.get("code_challenge_method"), "S256");
    assert.equal(params.get("redirect_uri"), redirectUri);
    assert.equal(params.get("scope"), "openid email profile");
    const setCookie = started.response.headers.get("Set-Cookie");
    assert(setCookie && setCookie.includes("HttpOnly") && setCookie.includes("SameSite=Lax"));
    const cookie = setCookie.split(";", 1)[0];
    const state = params.get("state");
    const challenge = params.get("code_challenge");
    assert(state && challenge && params.get("nonce") && state !== params.get("nonce"));
    const code = randomBytes(18).toString("base64url");
    const idToken = jwt.sign({
      ...identity, iss: issuer, aud: clientId, exp: Math.floor(Date.now() / 1000) + 300,
      nonce: params.get("nonce"), email_verified: true, ...claims,
    }, key, { algorithm: "RS256", keyid: "qa-key" });
    fakeCodes.set(code, { challenge, idToken });
    return { cookie, body: { code, state } };
  }

  try {
    emailService.send = async (notice) => { notices.push(notice); return "accepted"; };
    const beginPath = "/auth/google/start";
    const completePath = "/auth/google/complete";
    await api(beginPath, 403, "POST", { requestOrigin: "https://unrelated.example.test" });
    const original = await start({ role: "ADMIN" });
    await api(completePath, 401, "POST", { body: original.body });
    await api(completePath, 401, "POST", { ...original, body: { ...original.body, state: randomBytes(32).toString("base64url") } });
    await api(completePath, 400, "POST", { ...original, body: { ...original.body, role: "ADMIN" } });
    assert.equal(exchanges, 0);

    for (const claims of [
      { exp: 1 }, { aud: "different-client" }, { iss: "https://different.example.test" },
      { email_verified: false }, { nonce: randomBytes(32).toString("base64url") }, { azp: "different-client" },
    ]) {
      const result = await api(completePath, 401, "POST", await start(claims));
      assert.equal(result.body.code, "google-invalid");
    }
    await api(completePath, 401, "POST", await start({}, foreignKey));
    assert.equal(await prisma.user.count({ where: { googleSubject: identity.sub } }), 0);

    const started = await api(completePath, 200, "POST", original);
    const { user } = started.body.data;
    assert(!Object.hasOwn(started.body.data, "token"));
    assert(issuedCookie(started.response.headers).includes("HttpOnly"));
    const cookie = issuedCookie(started.response.headers).split(";", 1)[0];
    const token = issuedJwt(started.response.headers);
    await api("/auth/me", 200, "GET", { cookie });
    assert.equal(user.role, "USER");
    assert.equal(user.email, identity.email);
    assert(user.id && !Object.hasOwn(user, "passwordHash") && !Object.hasOwn(user, "googleSubject"));
    assert(started.response.headers.get("Set-Cookie")?.includes("Expires=Thu, 01 Jan 1970"));
    assert.deepEqual(await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { googleSubject: true, passwordHash: true } }), {
      googleSubject: identity.sub, passwordHash: null,
    });
    await api(completePath, 401, "POST", original);
    const returning = await api(completePath, 200, "POST", await start({ email: "changed-google@example.test" }));
    const second = returning.body.data;
    const secondCookie = issuedCookie(returning.response.headers).split(";", 1)[0];
    assert.equal(second.user.id, user.id);
    assert.equal(second.user.email, identity.email);
    assert.equal(await prisma.user.count({ where: { googleSubject: identity.sub } }), 1);
    await api("/admin/users", 403, "GET", { token });
    const profile = await api("/users/me", 200, "GET", { token });
    assert.equal(profile.body.data.canChangePassword, false);
    assert.ok(Number.isFinite(Date.parse(profile.body.data.emailVerifiedAt)));
    assert(!Object.hasOwn(profile.body.data, "passwordHash"));
    await api("/auth/login", 401, "POST", { body: { email: identity.email, password: "not-a-user-password" } });
    assert.equal((await api("/users/me/password", 409, "PATCH", { token, body: { currentPassword: "anything", newPassword: "replacement-password" } })).body.code, "password-unavailable");

    const conflict = await prisma.user.findUniqueOrThrow({ where: { email: "peer-admin@example.test" }, select: { id: true, role: true, googleSubject: true } });
    const result = await api(completePath, 409, "POST", await start({ sub: "unlinked-google-subject", email: "PEER-ADMIN@example.test" }));
    assert.equal(result.body.code, "google-email-conflict");
    assert.deepEqual(await prisma.user.findUnique({ where: { id: conflict.id }, select: { id: true, role: true, googleSubject: true } }), conflict);

    await api("/auth/logout", 204, "POST", { token });
    await api("/auth/me", 401, "GET", { token });
    await api("/auth/me", 200, "GET", { cookie: secondCookie });
    await api(`/admin/users/${user.id}/status`, 200, "PATCH", { token: adminToken, body: { status: "LOCKED" } });
    await api("/auth/me", 401, "GET", { cookie: secondCookie });
    await api(completePath, 401, "POST", await start());
    assert.equal(await prisma.authSession.count({ where: { userId: user.id, revokedAt: null } }), 0);
    assert.deepEqual(notices.map(({ to, template }) => [to, template]), [
      [identity.email, { kind: "account-security", event: "new-sign-in" }],
      [identity.email, { kind: "account-security", event: "new-sign-in" }],
      [identity.email, { kind: "account-security", event: "sessions-revoked" }],
    ]);
    assert.equal(new Set(notices.map(({ eventId }) => eventId)).size, 3);
    console.log(`${checks} Google sign-in HTTP checks passed with signed local fixtures.`);
    return checks;
  } finally {
    globalThis.fetch = realFetch;
    emailService.send = originalSend;
  }
}
