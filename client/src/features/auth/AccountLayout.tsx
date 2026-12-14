import { useState, type ReactNode } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import { TaskFlowBrand } from './AuthPage'
import { useAuth } from './authContext'
import { NotificationBell } from './NotificationBell'

function userInitials(fullName: string) {
  const parts = fullName.trim().split(/\s+/)
  return [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map((part) => part?.[0] ?? '')
    .join('').toLocaleUpperCase('en-GB') || 'TF'
}

export function UserAvatar({ fullName, size = 'small' }: { fullName: string; size?: 'small' | 'large' }) {
  return <span className={`tf-avatar tf-avatar-${size}`} aria-hidden="true">{userInitials(fullName)}</span>
}

const navClass = ({ isActive }: { isActive: boolean }) => `tf-sidebar-link${isActive ? ' tf-nav-active' : ''}`

export function AccountLayout({ area, page, children }: { area: string; page: string; children: ReactNode }) {
  const { session, signOut } = useAuth()
  const [navigationOpen, setNavigationOpen] = useState(false)
  if (session.status !== 'signedIn') return null

  const isAdmin = session.user.role === 'ADMIN'
  return (
    <div className="tf-account-layout">
      <aside className={`tf-sidebar${isAdmin ? ' tf-sidebar-admin' : ''}`} data-navigation-open={navigationOpen}>
        <Link className="tf-brand-link" to="/account"><TaskFlowBrand /></Link>
        <button type="button" className="tf-button tf-button-secondary tf-navigation-toggle" aria-expanded={navigationOpen} aria-controls="workspace-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>Menu</button>
        <nav id="workspace-navigation" aria-label="Workspace" onClick={() => setNavigationOpen(false)}>
          <p className="tf-nav-group">PERSONAL</p>
          <NavLink to="/dashboard" className={navClass}><AuthIcon name="calendar" size={19} /> Dashboard</NavLink>
          <NavLink to="/account" className={navClass}><AuthIcon name="user" size={19} /> Profile</NavLink>
          <NavLink to="/projects" className={navClass}><AuthIcon name="folder" size={19} /> My Projects</NavLink>
          <NavLink to="/tasks/me" className={navClass}><AuthIcon name="folder" size={19} /> My Tasks</NavLink>
          {isAdmin && <NavLink to="/admin/users" className={navClass}><AuthIcon name="shield" size={19} /> Administration</NavLink>}
          {isAdmin && <NavLink to="/admin/projects" className={navClass}><AuthIcon name="folder" size={19} /> All projects</NavLink>}
        </nav>
        <button type="button" className="tf-button tf-button-secondary tf-signout" onClick={() => void signOut()}>
          <AuthIcon name="logout" size={19} /> Sign out
        </button>
      </aside>
      <div className="tf-account-area">
        <header className="tf-account-header">
          <div className="tf-breadcrumb"><span>{area}</span><AuthIcon name="chevron" size={15} /><span>{page}</span></div>
          <div className="tf-header-tools"><NotificationBell /><UserAvatar fullName={session.user.fullName} /></div>
        </header>
        {children}
      </div>
    </div>
  )
}
