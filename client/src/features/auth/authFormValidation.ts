// Match the server's Zod email format for feedback before submission.
const emailPattern = /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/

export function emailFieldError(value: string, mode: 'login' | 'register' | 'resend' | 'recovery') {
  const email = value.trim().toLowerCase()
  if (!email) return 'Enter an email address.'
  if (mode !== 'login' && email.length > 254) return 'Use an email address with at most 254 characters.'
  if (!emailPattern.test(email)) return 'Enter a valid email address, such as you@example.com.'
}

export function fullNameFieldError(value: string) {
  const name = value.trim()
  if (!name) return 'Enter your full name.'
  if (name.length < 2 || name.length > 100 || name.includes('\u0000')) return 'Use 2 to 100 characters for your full name.'
}

const encoder = new TextEncoder()
const maxPasswordBytes = 72
const minPasswordLength = 8

export function currentPasswordFieldError(value: string) {
  if (!value) return 'Enter your current password.'
  if (encoder.encode(value).length > maxPasswordBytes) return 'Use at most 72 UTF-8 bytes.'
}

export function newPasswordRules(value: string, currentPassword?: string) {
  const rules = [
    { label: 'At least 8 characters', met: value.length >= minPasswordLength, error: 'Use at least 8 characters.' },
    { label: 'At most 72 UTF-8 bytes', met: encoder.encode(value).length <= maxPasswordBytes, error: 'Use at most 72 UTF-8 bytes.' },
  ]
  if (currentPassword !== undefined) {
    rules.push({
      label: 'Different from your current password',
      met: !!currentPassword && value !== currentPassword,
      error: 'Choose a password different from the current password.',
    })
  }
  return rules
}

export function newPasswordFieldError(value: string, currentPassword?: string) {
  if (!value) return 'Enter a new password.'
  return newPasswordRules(value, currentPassword || undefined).find(rule => !rule.met)?.error
}

export function passwordConfirmationError(password: string, confirmation: string) {
  if (!confirmation) return 'Confirm your password.'
  if (confirmation !== password) return 'The passwords do not match.'
}
