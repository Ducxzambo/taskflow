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
  if (!axios.isAxiosError(error)) return 'Something went wrong. Please try again.'
  if (!error.response) return 'Unable to connect to TaskFlow. Check your connection and try again.'

  switch (error.response.status) {
    case 400:
      return 'Invalid information. Check the fields and try again.'
    case 401:
      return action === 'login'
        ? 'The email or password is incorrect, or the account is unavailable.'
        : 'Your session is no longer valid. Please sign in again.'
    case 409:
      return 'This email address is already in use.'
    case 429: {
      const seconds = Number(error.response.headers['retry-after'])
      return Number.isSafeInteger(seconds) && seconds > 0
        ? `Too many requests. Please try again in ${seconds} seconds.`
        : 'Too many requests. Please try again later.'
    }
    default:
      return 'TaskFlow could not process the request. Please try again.'
  }
}
