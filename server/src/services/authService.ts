import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { environment } from "../config/environment.js";
import type {
  RegisterInput,
  LoginInput,
} from "../validators/authValidator.js";

const SALT_ROUNDS = 12;

export class EmailAlreadyExistsError extends Error {
  constructor() {
    super("Email already exists");
    this.name = "EmailAlreadyExistsError";
  }
}

export async function registerUser(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(
    input.password,
    SALT_ROUNDS
  );

  try {
    return await prisma.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        role: Role.USER,
        status: UserStatus.ACTIVE,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        status: true,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new EmailAlreadyExistsError();
    }

    throw error;
  }
}
const DUMMY_PASSWORD_HASH = await bcrypt.hash(
  "not-a-user-password",
  SALT_ROUNDS
);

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
      fullName: true,
      email: true,
      passwordHash: true,
      role: true,
      status: true,
    },
  });

  const passwordMatches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH
  );

  if (
    !user ||
    !passwordMatches ||
    user.status !== UserStatus.ACTIVE
  ) {
    throw new InvalidCredentialsError();
  }

  const token = jwt.sign({}, environment.JWT_SECRET, {
    algorithm: "HS256",
    subject: String(user.id),
    expiresIn: "1h",
  });

  return {
    token,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  };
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
