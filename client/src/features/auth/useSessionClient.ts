import axios from 'axios'
import { useMemo } from 'react'
import { useAuth } from './authContext'
import { createApiClient } from './apiClient'

export function useSessionClient() {
  const { requestWithSession } = useAuth()
  return useMemo(() => {
    const adapter = axios.getAdapter(axios.defaults.adapter)
    return createApiClient('/api', {
      adapter: config => requestWithSession(() => adapter(config)),
    })
  }, [requestWithSession])
}
