import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PasswordChangeForm, ProfileEditor } from './AccountForms'
import { AuthIcon } from './AuthIcon'
import { TaskFlowBrand } from './AuthPage'
import { useAuth } from './authContext'

function initials(fullName: string) {
  const parts = fullName.trim().split(/\s+/)
  return [parts[0], parts.length > 1 ? parts.at(-1) : undefined]
    .map((part) => part?.[0] ?? '')
    .join('').toLocaleUpperCase('vi') || 'TF'
}

export function AccountPage() {
  const { session, signOut } = useAuth()
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [editingPassword, setEditingPassword] = useState(false)
  if (session.status !== 'signedIn') return null

  const { user } = session
  const avatar = initials(user.fullName)

  return (
    <div className="tf-account-layout">
      <aside className="tf-sidebar">
        <Link className="tf-brand-link" to="/account"><TaskFlowBrand /></Link>
        <nav aria-label="Tài khoản">
          <p className="tf-nav-group">CÁ NHÂN</p>
          <Link to="/account" className="tf-nav-active" aria-current="page"><AuthIcon name="user" size={19} /> Hồ sơ</Link>
        </nav>
        <button type="button" className="tf-button tf-button-secondary tf-signout" onClick={() => void signOut()}>
          <AuthIcon name="logout" size={19} /> Đăng xuất
        </button>
      </aside>
      <div className="tf-account-area">
        <header className="tf-account-header">
          <div className="tf-breadcrumb"><span>Tài khoản</span><AuthIcon name="chevron" size={15} /><span>Hồ sơ</span></div>
          <span className="tf-avatar tf-avatar-small" aria-hidden="true">{avatar}</span>
        </header>
        <main className="tf-account-main">
          <div className="tf-account-title">
            <h1>Hồ sơ của tôi</h1>
            <p>Quản lý thông tin cá nhân và bảo mật tài khoản TaskFlow.</p>
          </div>
          <div className="tf-account-grid">
            <section className="tf-account-card" aria-labelledby="profile-heading">
              <div className="tf-account-card-heading">
                <h2 id="profile-heading">Thông tin cá nhân</h2>
                {!editingProfile && <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                  onClick={() => { setProfileSaved(false); setEditingProfile(true) }}>Chỉnh sửa hồ sơ</button>}
              </div>
              <div className="tf-profile-identity">
                <span className="tf-avatar tf-avatar-large" aria-hidden="true">{avatar}</span>
                <div><p className="tf-profile-name">{user.fullName}</p><p className="tf-profile-email">{user.email}</p></div>
              </div>
              <dl className="tf-details">
                <div><dt>Họ và tên</dt><dd>{user.fullName}</dd></div>
                <div><dt>Email</dt><dd>{user.email}</dd></div>
                <div><dt>Mã người dùng</dt><dd>#{user.id}</dd></div>
              </dl>
              {profileSaved && <div className="tf-notice tf-notice-success tf-profile-notice" role="status">
                <AuthIcon name="check" size={17} />Đã cập nhật hồ sơ.
              </div>}
              {editingProfile && <ProfileEditor fullName={user.fullName} onCancel={() => setEditingProfile(false)}
                onSaved={() => { setEditingProfile(false); setProfileSaved(true) }} />}
            </section>
            <div className="tf-account-secondary">
              <section className="tf-account-card" aria-labelledby="access-heading">
                <div className="tf-access-heading"><h2 id="access-heading">Quyền truy cập</h2><AuthIcon name="shield" size={19} /></div>
                <dl className="tf-details tf-access-details">
                  <div><dt>Vai trò hệ thống</dt><dd><span className="tf-badge">{user.role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'}</span></dd></div>
                  <div><dt>Trạng thái</dt><dd><span className="tf-badge tf-badge-active">{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}</span></dd></div>
                </dl>
              </section>
              <section className="tf-account-card" aria-labelledby="security-heading">
                <div className="tf-access-heading"><h2 id="security-heading">Bảo mật tài khoản</h2><AuthIcon name="lock" size={19} /></div>
                <p className="tf-security-description">Bạn sẽ đăng nhập lại sau khi đổi mật khẩu.</p>
                {editingPassword ? <PasswordChangeForm onCancel={() => setEditingPassword(false)} /> : (
                  <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                    onClick={() => setEditingPassword(true)}>Đổi mật khẩu</button>
                )}
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
