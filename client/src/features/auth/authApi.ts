import axios from 'axios'

export type AuthUser = {
  id: number
  fullName: string
  email: string
  role: 'USER' | 'ADMIN'
  status: 'ACTIVE' | 'LOCKED'
}

export type LoginSession = { id: string; createdAt: string; expiresAt: string; current: boolean }
export type LoginResult = { token: string; user: AuthUser }

type Credentials = { email: string; password: string }

type ApiResponse<Data> = { success: true; message: string; data: Data }

const client = axios.create({ baseURL: '/api/auth', timeout: 8_000 })

export function register(email: string) {
  return client.post('/register', { email })
}

export function resendVerification(email: string) {
  return client.post('/email-verification/resend', { email })
}

export function confirmVerification(input: { token: string; fullName: string; password: string }) {
  return client.post('/email-verification/confirm', input)
}

export function requestPasswordReset(email: string) {
  return client.post('/forgot-password', { email })
}

export function resetPassword(input: { token: string; newPassword: string }) {
  return client.post('/reset-password', input)
}

export function resetLinkError(error: unknown) {
  if (!axios.isAxiosError<{ code?: string }>(error)) return
  switch (error.response?.data?.code) {
    case 'reset-used': return 'used'
    case 'reset-expired': return 'expired'
    case 'reset-invalid': return 'invalid'
  }
}

export function verificationLinkError(error: unknown) {
  if (!axios.isAxiosError<{ code?: string }>(error)) return
  switch (error.response?.data?.code) {
    case 'verification-used': return 'used'
    case 'verification-expired': return 'expired'
    case 'verification-invalid': return 'invalid'
  }
}

export async function login(input: Credentials) {
  const response = await client.post<ApiResponse<LoginResult>>('/login', input)
  return response.data.data
}

export async function beginGoogleSignIn() {
  const response = await client.post<ApiResponse<{ authorizationUrl: string }>>('/google/start')
  return response.data.data.authorizationUrl
}

export async function completeGoogleSignIn(code: string, state: string) {
  const response = await client.post<ApiResponse<LoginResult>>('/google/complete', { code, state }, { timeout: 18_000 })
  return response.data.data
}

export function googleSignInError(error: unknown) {
  if (axios.isAxiosError<{ code?: string }>(error)) {
    const response = error.response
    if (!response) return 'Không thể kết nối đến TaskFlow. Vui lòng thử lại.'
    if (response.data?.code === 'google-email-conflict') return 'Email này đã có tài khoản TaskFlow. Hãy dùng phương thức đăng nhập đã thiết lập cho tài khoản đó.'
    if (response.data?.code === 'google-unavailable') return 'Đăng nhập bằng Google hiện chưa khả dụng. Vui lòng thử lại sau hoặc dùng mật khẩu TaskFlow.'
    if (response.status === 429) return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi rồi thử lại.'
  }
  return 'Không thể đăng nhập bằng Google. Vui lòng bắt đầu lại.'
}

export async function currentUser(token: string, signal?: AbortSignal) {
  const response = await client.get<ApiResponse<AuthUser>>('/me', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  return response.data.data
}

export function logout(token: string) {
  return client.post('/logout', undefined, { headers: { Authorization: `Bearer ${token}` } })
}

export async function listLoginSessions(token: string, signal: AbortSignal) {
  const response = await client.get<ApiResponse<LoginSession[]>>('/sessions', {
    headers: { Authorization: `Bearer ${token}` }, signal,
  })
  return response.data.data
}

export async function revokeLoginSession(token: string, sessionId?: string) {
  const path = sessionId ? `/sessions/${encodeURIComponent(sessionId)}` : '/sessions'
  await client.delete(path, { headers: { Authorization: `Bearer ${token}` } })
}

export function sessionRevocationError(error: unknown) {
  if (axios.isAxiosError(error) && !error.response) {
    return 'Chưa nhận được phản hồi từ máy chủ. Hãy đóng hộp thoại và làm mới danh sách phiên để kiểm tra.'
  }
  return authErrorMessage(error, 'restore')
}

export function isUnauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401
}

export function isForbidden(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 403
}

export function authErrorMessage(error: unknown, action: 'login' | 'register' | 'restore') {
  if (!axios.isAxiosError(error)) return 'Có lỗi xảy ra. Vui lòng thử lại.'
  if (!error.response) return 'Không thể kết nối đến TaskFlow. Kiểm tra kết nối và thử lại.'

  switch (error.response.status) {
    case 400:
      return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường và thử lại.'
    case 401:
      return action === 'login'
        ? 'Email hoặc mật khẩu không đúng, hoặc tài khoản chưa thể đăng nhập.'
        : 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.'
    case 429: {
      const seconds = Number(error.response.headers['retry-after'])
      return Number.isSafeInteger(seconds) && seconds > 0
        ? `Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${seconds} giây.`
        : 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
    }
    default:
      return 'TaskFlow chưa thể xử lý yêu cầu. Vui lòng thử lại.'
  }
}
