import axios, { AxiosHeaders } from 'axios'
import { useMemo } from 'react'
import { useAuth } from './authContext'

export function useSessionClient() {
  const { requestWithSession } = useAuth()
  return useMemo(() => {
    const adapter = axios.getAdapter(axios.defaults.adapter)
    return axios.create({
      baseURL: '/api', timeout: 8000,
      adapter: config => requestWithSession(token => adapter({
        ...config, headers: AxiosHeaders.from(config.headers).set('Authorization', `Bearer ${token}`),
      })),
    })
  }, [requestWithSession])
}
