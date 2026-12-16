import type { Request, RequestHandler, Response } from "express";
import { z } from "zod";
import { exchangeGoogleCode, googleConfiguration, googleFlowSeconds, GoogleOidcError, readGoogleFlow, startGoogleFlow } from "../services/googleOidc.js";
import { signInWithGoogle } from "../services/googleSignInService.js";
import { setSessionCookie } from "../middlewares/sessionCookie.js";

const callbackSchema = z.strictObject({
  state: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code: z.string().min(1).max(4096),
});

function sendError(response: Response, error: unknown) {
  if (!(error instanceof GoogleOidcError)) throw error;
  if (error.kind === "unavailable") {
    response.status(503).json({ success: false, code: "google-unavailable", message: "Google authentication unavailable" });
  } else {
    response.status(401).json({ success: false, code: "google-invalid", message: "Invalid Google authorization" });
  }
}

function configForRequest(request: Request, response: Response) {
  const config = googleConfiguration();
  if (!config) {
    sendError(response, new GoogleOidcError("unavailable"));
    return null;
  }
  if (request.get("Origin") !== config.origin) {
    response.status(403).json({ success: false, code: "google-invalid", message: "Invalid Google authorization origin" });
    return null;
  }
  return config;
}

function flowCookie(secure: boolean) {
  return {
    name: secure ? "__Host-taskflow-google" : "taskflow-google",
    options: { httpOnly: true, sameSite: "lax" as const, secure, path: "/" },
  };
}

export const beginGoogleSignIn: RequestHandler = async (request, response) => {
  const config = configForRequest(request, response);
  if (!config) return;
  try {
    const { cookie, authorizationUrl } = await startGoogleFlow(config);
    const { name, options } = flowCookie(config.secure);
    response.cookie(name, cookie, { ...options, maxAge: googleFlowSeconds * 1000 });
    response.json({ success: true, data: { authorizationUrl } });
  } catch (error) {
    sendError(response, error);
  }
};

export const completeGoogleSignIn: RequestHandler = async (request, response) => {
  const config = configForRequest(request, response);
  if (!config) return;
  const input = callbackSchema.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ success: false, code: "google-invalid", message: "Invalid Google callback" });
    return;
  }
  const { name, options } = flowCookie(config.secure);
  const prefix = name + "=";
  const cookies = (request.get("Cookie") ?? "").split(";").map((value) => value.trim()).filter((value) => value.startsWith(prefix));
  try {
    const cookie = cookies.length === 1 ? cookies[0].slice(prefix.length) : "";
    const flow = readGoogleFlow(cookie, input.data.state);
    response.clearCookie(name, options);
    const identity = await exchangeGoogleCode(config, input.data.code, flow);
    const result = await signInWithGoogle(identity);
    if (result.outcome === "email-conflict") {
      response.status(409).json({ success: false, code: "google-email-conflict", message: "Email is already in use in TaskFlow" });
      return;
    }
    if (result.outcome === "inactive") {
      sendError(response, new GoogleOidcError("invalid"));
      return;
    }
    const { token, user, expiresAt } = result.session;
    setSessionCookie(response, token, expiresAt);
    response.json({ success: true, message: "Google login successful", data: { user, expiresAt } });
  } catch (error) {
    sendError(response, error);
  }
};
