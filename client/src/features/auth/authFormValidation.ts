// Match the server's Zod email format for feedback before submission.
const emailPattern = /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/

export function emailFieldError(value: string) {
  const email = value.trim()
  if (!email) return 'Enter an email address.'
  if (email.length > 254 || !emailPattern.test(email.toLowerCase())) return 'Enter a valid email address.'
}

export function newPasswordFieldError(value: string) {
  if (value.length < 8) return 'Use at least 8 characters.'
  if (new TextEncoder().encode(value).length > 72) return 'Passwords cannot exceed 72 bytes.'
}

export function passwordConfirmationError(password: string, confirmation: string) {
  if (!confirmation) return 'Confirm your password.'
  if (confirmation !== password) return 'The passwords do not match.'
}
