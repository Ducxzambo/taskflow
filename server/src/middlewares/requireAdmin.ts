import { Role, UserStatus } from "@prisma/client";
import type { RequestHandler } from "express";
import { prisma } from "../config/database.js";

export const requireAdmin: RequestHandler = async (request, response, next) => {
  const userId = request.auth?.userId;
  const user = userId === undefined
    ? null
    : await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });

  if (!user || user.status !== UserStatus.ACTIVE) {
    response.set("WWW-Authenticate", "Bearer");
    response.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  if (user.role !== Role.ADMIN) {
    response.status(403).json({ success: false, message: "Administrator access required" });
    return;
  }

  next();
};
