import bcrypt from "bcrypt";
import { UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { UpdatePasswordInput } from "../validators/userValidator.js";

const SALT_ROUNDS = 12;

export async function updateProfile(userId: number, fullName: string) {
  const [user] = await prisma.user.updateManyAndReturn({
    where: { id: userId, status: UserStatus.ACTIVE },
    data: { fullName },
    select: { id: true, fullName: true, email: true, role: true, status: true },
  });
  return user;
}

type PasswordUpdateResult = "updated" | "inactive" | "incorrect" | "unchanged" | "conflict";

export async function updatePassword(userId: number, input: UpdatePasswordInput): Promise<PasswordUpdateResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE },
    select: { passwordHash: true },
  });
  if (!user) return "inactive";

  if (!await bcrypt.compare(input.currentPassword, user.passwordHash)) return "incorrect";
  if (input.currentPassword === input.newPassword) return "unchanged";

  const passwordHash = await bcrypt.hash(input.newPassword, SALT_ROUNDS);
  const { count } = await prisma.user.updateMany({
    where: { id: userId, status: UserStatus.ACTIVE, passwordHash: user.passwordHash },
    data: { passwordHash },
  });
  if (count === 1) return "updated";

  const activeUser = await prisma.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE },
    select: { id: true },
  });
  return activeUser ? "conflict" : "inactive";
}
