import type { ReactNode } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import { TaskFlowBrand } from './AuthPage'
import { useAuth } from './authContext'

function userInitials(fullName: string) {
  const parts = fullName.trim().split(/\s+/)
  return [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map((part) => part?.[0] ?? '')
    .join('').toLocaleUpperCase('vi') || 'TF'
}

export function UserAvatar({ fullName, size = 'small' }: { fullName: string; size?: 'small' | 'large' }) {
  return <span className={`tf-avatar tf-avatar-${size}`} aria-hidden="true">{userInitials(fullName)}</span>
}

const navClass = ({ isActive }: { isActive: boolean }) => `tf-sidebar-link${isActive ? ' tf-nav-active' : ''}`

export function AccountLayout({ area, page, children }: { area: string; page: string; children: ReactNode }) {
  const { session, signOut } = useAuth()
  if (session.status !== 'signedIn') return null

  const isAdmin = session.user.role === 'ADMIN'
  return (
    <div className="tf-account-layout">
      <aside className={`tf-sidebar${isAdmin ? ' tf-sidebar-admin' : ''}`}>
        <Link className="tf-brand-link" to="/account"><TaskFlowBrand /></Link>
        <nav aria-label="Tài khoản">
          <p className="tf-nav-group">CÁ NHÂN</p>
          <NavLink to="/account" className={navClass}><AuthIcon name="user" size={19} /> Hồ sơ</NavLink>
          <NavLink to="/projects" className={navClass}><AuthIcon name="folder" size={19} /> Dự án của tôi</NavLink>
          <NavLink to="/tasks/me" className={navClass}><AuthIcon name="folder" size={19} /> Công việc của tôi</NavLink>
          {isAdmin && <NavLink to="/admin/users" className={navClass}><AuthIcon name="shield" size={19} /> Quản trị</NavLink>}
          {isAdmin && <NavLink to="/admin/projects" className={navClass}><AuthIcon name="folder" size={19} /> Dự án</NavLink>}
        </nav>
        <button type="button" className="tf-button tf-button-secondary tf-signout" onClick={() => void signOut()}>
          <AuthIcon name="logout" size={19} /> Đăng xuất
        </button>
      </aside>
      <div className="tf-account-area">
        <header className="tf-account-header">
          <div className="tf-breadcrumb"><span>{area}</span><AuthIcon name="chevron" size={15} /><span>{page}</span></div>
          <UserAvatar fullName={session.user.fullName} />
        </header>
        {children}
      </div>
    </div>
  )
}
