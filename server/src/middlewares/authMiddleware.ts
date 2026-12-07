import { UserStatus } from "@prisma/client";
import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { environment } from "../config/environment.js";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: number };
    }
  }
}

const tokenClaims = z.object({
  sub: z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().max(2_147_483_647)),
  exp: z.number().int().positive(),
});

function readTokenSubject(token: string): number | undefined {
  try {
    const decoded = jwt.verify(token, environment.JWT_SECRET, { algorithms: ["HS256"] });
    const claims = tokenClaims.safeParse(decoded);
    return claims.success ? claims.data.sub : undefined;
  } catch {
    return undefined;
  }
}

export const authenticate: RequestHandler = async (request, response, next) => {
  const token = request.get("Authorization")?.match(/^Bearer +(\S+)$/i)?.[1];
  const userId = token ? readTokenSubject(token) : undefined;
  const user = userId === undefined
    ? null
    : await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });

  if (!user || user.status !== UserStatus.ACTIVE) {
    response.set("WWW-Authenticate", "Bearer");
    response.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  request.auth = { userId: user.id };
  next();
};
