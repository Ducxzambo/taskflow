// Match the server's Zod email format for feedback before submission.
const emailPattern = /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/

export function emailFieldError(value: string) {
  const email = value.trim()
  if (!email) return 'Nhập địa chỉ email.'
  if (email.length > 254 || !emailPattern.test(email.toLowerCase())) return 'Nhập địa chỉ email hợp lệ.'
}

export function newPasswordFieldError(value: string) {
  if (value.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.'
  if (new TextEncoder().encode(value).length > 72) return 'Mật khẩu không được vượt quá 72 byte.'
}

export function passwordConfirmationError(password: string, confirmation: string) {
  if (!confirmation) return 'Nhập lại mật khẩu.'
  if (confirmation !== password) return 'Mật khẩu nhập lại chưa khớp.'
}
