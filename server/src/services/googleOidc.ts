import { createHash, createPublicKey, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { environment } from "../config/environment.js";

const issuer = "https://accounts.google.com";
const discoveryUrl = new URL("/.well-known/openid-configuration", issuer).href;
const flowAudience = "taskflow-google-authorization";
export const googleFlowSeconds = 10 * 60;

function httpsEndpoint(host: string) {
  return z.url().refine((value) => {
    const url = new URL(value);
    return url.origin === `https://${host}` && !url.username && !url.password;
  });
}

const discoverySchema = z.object({
  issuer: z.literal(issuer),
  authorization_endpoint: httpsEndpoint("accounts.google.com"),
  token_endpoint: httpsEndpoint("oauth2.googleapis.com"),
  jwks_uri: httpsEndpoint("www.googleapis.com"),
});
const publicKeysSchema = z.object({ keys: z.array(z.object({
  kid: z.string(), kty: z.literal("RSA"), n: z.string(), e: z.string(),
  alg: z.literal("RS256").optional(), use: z.literal("sig").optional(),
})) });
const nonceValue = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const flowSchema = z.object({ state: nonceValue, nonce: nonceValue, verifier: nonceValue, exp: z.number().int() });
const identitySchema = z.object({
  sub: z.string().min(1).max(255).regex(/^[\x21-\x7e]+$/),
  aud: z.string(),
  email: z.string().trim().toLowerCase().max(254).email(),
  email_verified: z.literal(true),
  exp: z.number().int().positive(),
  iat: z.number().int().positive(),
  nonce: nonceValue,
  azp: z.string().optional(),
  name: z.string().optional(),
});

type GoogleFlow = z.infer<typeof flowSchema>;
export type GoogleIdentity = Pick<z.infer<typeof identitySchema>, "sub" | "email" | "name">;

export class GoogleOidcError extends Error {
  constructor(readonly kind: "invalid" | "unavailable") {
    super(kind === "invalid" ? "Invalid Google authorization" : "Google authentication unavailable");
  }
}

export function googleConfiguration() {
  const clientId = environment.GOOGLE_CLIENT_ID;
  const clientSecret = environment.GOOGLE_CLIENT_SECRET;
  const origin = new URL(environment.CLIENT_URL);
  const secure = origin.protocol === "https:";
  const local = origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (!clientId || !clientSecret || (!secure && !local)) return null;
  return { clientId, clientSecret, origin: origin.origin, secure, redirectUri: `${origin.origin}/auth/google/callback` };
}

type GoogleConfig = NonNullable<ReturnType<typeof googleConfiguration>>;

async function providerFetch(url: string, init?: RequestInit) {
  try {
    return await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(5000) });
  } catch {
    throw new GoogleOidcError("unavailable");
  }
}

async function providerJson<T>(response: globalThis.Response, schema: z.ZodType<T>) {
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new GoogleOidcError("unavailable");
  return result.data;
}

function cachedProviderJson<T>(schema: z.ZodType<T>) {
  let cached: { url: string; data: T; until: number } | undefined;
  let pending: Promise<T> | undefined;
  return async (url: string, refresh = false): Promise<T> => {
    if (!refresh && cached?.url === url && cached.until > Date.now()) return cached.data;
    if (pending) return pending;
    pending = (async () => {
      const response = await providerFetch(url);
      if (!response.ok) throw new GoogleOidcError("unavailable");
      const data = await providerJson(response, schema);
      const cacheControl = response.headers.get("Cache-Control") ?? "";
      const maxAge = /(?:^|,)\s*max-age=([0-9]+)\b/i.exec(cacheControl);
      const seconds = /\b(?:no-cache|no-store)\b/i.test(cacheControl) ? 0 : Math.min(Number(maxAge?.[1] ?? 0), 86400);
      cached = { url, data, until: Date.now() + seconds * 1000 };
      return data;
    })();
    try {
      return await pending;
    } finally {
      pending = undefined;
    }
  };
}

const discover = cachedProviderJson(discoverySchema);
const getKeys = cachedProviderJson(publicKeysSchema);
const randomValue = () => randomBytes(32).toString("base64url");

export async function startGoogleFlow(config: GoogleConfig) {
  const metadata = await discover(discoveryUrl);
  const state = randomValue();
  const nonce = randomValue();
  const verifier = randomValue();
  const cookie = jwt.sign({ state, nonce, verifier }, environment.JWT_SECRET, {
    algorithm: "HS256", audience: flowAudience, expiresIn: googleFlowSeconds,
  });
  const url = new URL(metadata.authorization_endpoint);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code", scope: "openid email profile", state, nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  }).toString();
  return { authorizationUrl: url.href, cookie };
}

export function readGoogleFlow(cookie: string, state: string): GoogleFlow {
  try {
    const result = flowSchema.parse(jwt.verify(cookie, environment.JWT_SECRET, { algorithms: ["HS256"], audience: flowAudience }));
    if (result.state === state) return result;
  } catch {
    // Never expose token parsing or signature errors to the caller.
  }
  throw new GoogleOidcError("invalid");
}

export async function exchangeGoogleCode(config: GoogleConfig, code: string, flow: GoogleFlow): Promise<GoogleIdentity> {
  const metadata = await discover(discoveryUrl);
  const response = await providerFetch(metadata.token_endpoint, {
    method: "POST",
    body: new URLSearchParams({
      code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri,
      code_verifier: flow.verifier, grant_type: "authorization_code",
    }),
  });
  if (!response.ok) throw new GoogleOidcError(response.status >= 500 || response.status === 429 ? "unavailable" : "invalid");
  const { id_token: token } = await providerJson(response, z.object({ id_token: z.string().max(16384) }));
  const decoded = jwt.decode(token, { complete: true });
  if (decoded?.header.alg !== "RS256" || !decoded.header.kid) throw new GoogleOidcError("invalid");
  const matchesHeader = ({ kid }: { kid: string }) => kid === decoded.header.kid;
  const cachedKeys = await getKeys(metadata.jwks_uri);
  const key = cachedKeys.keys.find(matchesHeader) ?? (await getKeys(metadata.jwks_uri, true)).keys.find(matchesHeader);
  if (!key) throw new GoogleOidcError("invalid");

  try {
    const claims = identitySchema.parse(jwt.verify(token, createPublicKey({ key, format: "jwk" }), {
      algorithms: ["RS256"], issuer: [issuer, "accounts.google.com"], audience: config.clientId,
    }));
    if (claims.aud !== config.clientId || claims.nonce !== flow.nonce
      || (claims.azp !== undefined && claims.azp !== config.clientId) || claims.iat > Date.now() / 1000 + 60) {
      throw new GoogleOidcError("invalid");
    }
    return { sub: claims.sub, email: claims.email, name: claims.name };
  } catch {
    throw new GoogleOidcError("invalid");
  }
}
