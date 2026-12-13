import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { issueAuthSession } from "./authSessionService.js";
import { findRegisteredEmail } from "./authService.js";
import type { GoogleIdentity } from "./googleOidc.js";

const selectId = { id: true } as const;

export async function signInWithGoogle(identity: GoogleIdentity) {
  const where = { googleSubject: identity.sub };
  let user = await prisma.user.findUnique({ where, select: selectId });
  if (!user) {
    const existingEmail = await findRegisteredEmail(identity.email);
    if (existingEmail && existingEmail.googleSubject !== identity.sub) return { outcome: "email-conflict" } as const;

    const name = identity.name?.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    const fallbackName = identity.email.split("@")[0].slice(0, 100);
    try {
      user = await prisma.user.create({
        data: {
          fullName: name && name.length >= 2 ? name : fallbackName.length >= 2 ? fallbackName : "TaskFlow User",
          email: identity.email,
          googleSubject: identity.sub,
          emailVerifiedAt: new Date(),
          role: Role.USER,
          status: UserStatus.ACTIVE,
        },
        select: selectId,
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
      // A concurrent callback may have created this subject. Email never establishes a link.
      user = await prisma.user.findUnique({ where, select: selectId });
      if (!user) return { outcome: "email-conflict" } as const;
    }
  }

  const session = await issueAuthSession(user.id);
  return session ? { outcome: "signed-in", session } as const : { outcome: "inactive" } as const;
}
