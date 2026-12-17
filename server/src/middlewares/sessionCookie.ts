import type { CookieOptions, Request, RequestHandler, Response } from "express";
import { environment } from "../config/environment.js";

const clientOrigin = new URL(environment.CLIENT_URL);
const secure = process.env.NODE_ENV === "production" || clientOrigin.protocol === "https:";
const name = secure ? "__Host-taskflow-session" : "taskflow-session";
const options: CookieOptions = { httpOnly: true, secure, sameSite: "lax", path: "/" };

function sessionCookies(request: Request) {
  const prefix = name + "=";
  return (request.get("Cookie") ?? "").split(";").map(part => part.trim())
    .filter(part => part.startsWith(prefix)).map(part => part.slice(prefix.length));
}

export function readSessionCookie(request: Request) {
  const cookies = sessionCookies(request);
  return cookies.length === 1 ? cookies[0] : undefined;
}

export function setSessionCookie(response: Response, token: string, expiresAt: Date) {
  response.cookie(name, token, { ...options, expires: expiresAt });
}

export function clearSessionCookie(request: Request, response: Response) {
  if (request.auth?.transport === "cookie") response.clearCookie(name, options);
}

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const signInPaths = new Set(["/auth/login", "/auth/google/start", "/auth/google/complete"]);

export const protectBrowserWrites: RequestHandler = (request, response, next) => {
  if (safeMethods.has(request.method)) return next();

  const origin = request.get("Origin");
  const browserRequest = origin !== undefined || request.get("Sec-Fetch-Site") !== undefined
    || sessionCookies(request).length > 0;
  if (!browserRequest && !signInPaths.has(request.path.toLowerCase().replace(/\/+$/, ""))) return next();

  if (origin === clientOrigin.origin && request.get("X-TaskFlow-Request") === "1") return next();
  response.set("Cache-Control", "no-store").status(403).json({
    success: false, code: "csrf-rejected", message: "Untrusted request origin",
  });
};
