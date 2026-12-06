import axios from 'axios'

export type AuthUser = {
  id: number
  fullName: string
  email: string
  role: 'USER' | 'ADMIN'
  status: 'ACTIVE' | 'LOCKED'
}

type Credentials = { email: string; password: string }

type ApiResponse<Data> = { success: true; message: string; data: Data }

const client = axios.create({ baseURL: '/api/auth', timeout: 8_000 })

export function register(input: Credentials & { fullName: string }) {
  return client.post<ApiResponse<AuthUser>>('/register', input)
}

export async function login(input: Credentials) {
  const response = await client.post<ApiResponse<{ token: string; user: AuthUser }>>('/login', input)
  return response.data.data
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
    case 409:
      return 'Email này đã được sử dụng.'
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
