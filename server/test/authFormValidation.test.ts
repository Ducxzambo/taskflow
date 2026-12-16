import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentPasswordFieldError, emailFieldError, fullNameFieldError,
  newPasswordFieldError, newPasswordRules, passwordConfirmationError,
} from "../../client/src/features/auth/authFormValidation.js";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema, verifyEmailSchema } from "../src/validators/authValidator.js";
import { updatePasswordSchema, updateProfileSchema } from "../src/validators/userValidator.js";

const token = "x".repeat(43);

test("email validation follows each endpoint, including the 254-character boundary", () => {
  const atLimit = "a".repeat(242) + "@example.org";
  for (const email of ["", " ", "x@", "a..b@example.org", " Valid+1@Example.org ", atLimit, "a" + atLimit]) {
    assert.equal(!emailFieldError(email, "login"), loginSchema.safeParse({ email, password: "a" }).success);
    for (const mode of ["register", "resend"] as const) {
      assert.equal(!emailFieldError(email, mode), registerSchema.safeParse({ email }).success);
    }
    assert.equal(!emailFieldError(email, "recovery"), forgotPasswordSchema.safeParse({ email }).success);
  }
  assert.equal(emailFieldError("a" + atLimit, "login"), undefined);
  assert.ok(emailFieldError("a" + atLimit, "register"));
});

test("new password checklist and validation follow Zod for length and UTF-8 byte limits", () => {
  for (const [password, valid] of [
    ["", false], ["a".repeat(7), false], ["a".repeat(8), true], ["a".repeat(72), true], ["a".repeat(73), false],
    ["á".repeat(36), true], ["á".repeat(36) + "a", false], ["🙂".repeat(18), true], ["🙂".repeat(19), false],
  ] as const) {
    assert.equal(!newPasswordFieldError(password), valid);
    assert.equal(newPasswordRules(password).every(rule => rule.met), valid);
    assert.equal(verifyEmailSchema.safeParse({ token, fullName: "Demo", password }).success, valid);
    assert.equal(resetPasswordSchema.safeParse({ token, newPassword: password }).success, valid);
    assert.equal(updatePasswordSchema.safeParse({ currentPassword: "old", newPassword: password }).success, valid);
  }
});

test("existing passwords allow short credentials and enforce the byte limit", () => {
  for (const password of ["", "a", "á".repeat(36), "á".repeat(36) + "a"]) {
    const valid = !currentPasswordFieldError(password);
    assert.equal(valid, loginSchema.safeParse({ email: "demo@example.org", password }).success);
    assert.equal(valid, updatePasswordSchema.safeParse({ currentPassword: password, newPassword: "new-password" }).success);
  }
});

test("password changes reject reuse and confirmations must match exactly", () => {
  const value = "test-password";
  assert.ok(newPasswordFieldError(value, value));
  assert.equal(newPasswordRules(value, value).at(-1)?.met, false);
  assert.equal(newPasswordFieldError(value, "old"), undefined);
  assert.ok(passwordConfirmationError(value, ""));
  assert.ok(passwordConfirmationError(value, value + " "));
  assert.equal(passwordConfirmationError(value, value), undefined);
});

test("verification and profile names share trimmed length and null character checks", () => {
  for (const fullName of ["", " A ", " Ab ", "a".repeat(100), "a".repeat(101), "a\u0000b"]) {
    const valid = !fullNameFieldError(fullName);
    assert.equal(valid, verifyEmailSchema.safeParse({ token, fullName, password: "abcdefgh" }).success);
    assert.equal(valid, updateProfileSchema.safeParse({ fullName }).success);
  }
});
