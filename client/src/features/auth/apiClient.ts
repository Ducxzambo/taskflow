import axios, { type CreateAxiosDefaults } from 'axios'

export function createApiClient(baseURL: string, options?: Pick<CreateAxiosDefaults, 'adapter'>) {
  return axios.create({
    baseURL,
    timeout: 8_000,
    headers: { 'X-TaskFlow-Request': '1' },
    ...options,
  })
}
