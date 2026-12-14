import bcrypt from "bcrypt";
import { Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { issueAuthSession } from "./authSessionService.js";
import type { LoginInput } from "../validators/authValidator.js";

const SALT_ROUNDS = 12;

export function hashPassword(password: string) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function findRegisteredEmail(email: string, database: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma) {
  // Use literal case-insensitive equality. Addresses can include SQL LIKE metacharacters.
  const [user] = await database.$queryRaw<{ id: number; googleSubject: string | null }[]>`
    SELECT "id", "googleSubject" FROM "users"
    WHERE lower("email") = ${email}
    ORDER BY ("email" = ${email}) DESC, "id"
    LIMIT 1
  `;
  return user;
}
const DUMMY_PASSWORD_HASH = await hashPassword("not-a-user-password");

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: {
      email: input.email,
    },
    select: {
      id: true,
      passwordHash: true,
      status: true,
    },
  });

  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH
  );

  if (
    !user ||
    !user.passwordHash ||
    !passwordMatches ||
    user.status !== UserStatus.ACTIVE
  ) {
    throw new InvalidCredentialsError();
  }

  const session = await issueAuthSession(user.id, user.passwordHash);
  if (!session) throw new InvalidCredentialsError();
  return session;
}

export function getCurrentUser(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      status: true,
    },
  });
}
