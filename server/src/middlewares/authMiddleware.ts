import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { environment } from "../config/environment.js";
import { findActiveSession } from "../services/authSessionService.js";
import { authSessionIdSchema } from "../validators/authValidator.js";
import { readSessionCookie } from "./sessionCookie.js";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: number; sessionId: string; expiresAt: Date; transport: "cookie" | "bearer" };
    }
  }
}

const tokenClaims = z.object({
  sub: z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().max(2_147_483_647)),
  exp: z.number().int().positive(),
  sid: authSessionIdSchema,
});

function readTokenClaims(token: string) {
  try {
    const decoded = jwt.verify(token, environment.JWT_SECRET, { algorithms: ["HS256"] });
    const claims = tokenClaims.safeParse(decoded);
    return claims.success ? claims.data : undefined;
  } catch {
    return undefined;
  }
}

export const authenticate: RequestHandler = async (request, response, next) => {
  const authorization = request.get("Authorization");
  const transport = authorization === undefined ? "cookie" : "bearer";
  const token = transport === "cookie" ? readSessionCookie(request) : authorization?.match(/^Bearer +(\S+)$/i)?.[1];
  const claims = token ? readTokenClaims(token) : undefined;
  const session = claims ? await findActiveSession(claims.sub, claims.sid) : null;

  if (!session) {
    response.set("Cache-Control", "no-store").set("WWW-Authenticate", "Bearer");
    response.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  response.set("Cache-Control", "no-store");
  request.auth = { userId: session.userId, sessionId: session.id, expiresAt: session.expiresAt, transport };
  next();
};
