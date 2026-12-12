import { useEffect, useState } from 'react'

function readLink(hash: string, revision: number) {
  const values = new URLSearchParams(hash.slice(1)).getAll('token')
  const token = values.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(values[0]) ? values[0] : null
  return { token, hasFragment: Boolean(hash), revision }
}

export function useEmailActionLink() {
  const [link, setLink] = useState(() => readLink(window.location.hash, 0))
  useEffect(() => {
    function clearFragment() {
      if (window.location.hash) {
        window.history.replaceState(window.history.state, '', window.location.pathname)
      }
    }

    function openLink() {
      const hash = window.location.hash
      if (!hash) return
      setLink((previous) => readLink(hash, previous.revision + 1))
      clearFragment()
    }

    clearFragment()
    window.addEventListener('hashchange', openLink)
    return () => window.removeEventListener('hashchange', openLink)
  }, [])
  return link
}
