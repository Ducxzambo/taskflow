type IconName = 'check' | 'mail' | 'lock' | 'user' | 'eye' | 'eyeOff' | 'arrow' | 'logout' | 'shield' | 'alert' | 'chevron' | 'folder' | 'calendar' | 'search' | 'bell'

export function AuthIcon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths = {
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></>,
    user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2" /></>,
    eye: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
    eyeOff: <><path d="m3 3 18 18M10 6.2a8 8 0 0 1 2-.2c6 0 9.5 6 9.5 6a15 15 0 0 1-3.2 3.6M6 8a15 15 0 0 0-3.5 4s3.5 6 9.5 6a9 9 0 0 0 3-.5" /></>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
    logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4m-1-8h11m-4-4 4 4-4 4" /></>,
    shield: <path d="m12 3 7 3v5c0 4-2.8 7.2-7 10-4.2-2.8-7-6-7-10V6l7-3Zm-3 9 2 2 4-4" />,
    alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v4m0 4h.01" /></>,
    chevron: <path d="m9 6 6 6-6 6" />,
    folder: <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2" /></>,
    search: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4.5 4.5" /></>,
  }
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}
