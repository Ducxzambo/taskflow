import { useEffect, useState } from 'react'
import { PasswordChangeForm, ProfileEditor } from './AccountForms'
import { AccountLayout, UserAvatar } from './AccountLayout'
import { AccountSessions } from './AccountSessions'
import { AuthIcon } from './AuthIcon'
import { useAuth } from './authContext'
import type { AuthUser } from './authApi'
import { getUserProfile, userErrorMessage, type UserProfile } from './userApi'

export function AccountPage() {
  const { session } = useAuth()
  return session.status === 'signedIn' ? <AccountProfile key={session.user.id} user={session.user} /> : null
}

function AccountProfile({ user }: { user: AuthUser }) {
  const { requestWithSession } = useAuth()
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [editingPassword, setEditingPassword] = useState(false)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileError, setProfileError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void requestWithSession((token) => getUserProfile(token, controller.signal)).then((data) => {
      if (!controller.signal.aborted) setProfile(data)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setProfileError(userErrorMessage(error))
    })
    return () => controller.abort()
  }, [requestWithSession, retry])

  return (
    <AccountLayout area="Tài khoản" page="Hồ sơ">
      <main className="tf-account-main">
        <div className="tf-account-title tf-profile-heading">
          <UserAvatar fullName={user.fullName} size="large" />
          <div>
            <h1>Hồ sơ của tôi</h1>
            <p className="tf-profile-name">{user.fullName}</p>
          </div>
        </div>
        <div className="tf-account-grid">
          <section className="tf-account-card" aria-labelledby="profile-heading">
            <div className="tf-account-card-heading">
              <h2 id="profile-heading"><AuthIcon name="user" size={18} />Thông tin cá nhân</h2>
              {profile && !editingProfile && <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                onClick={() => { setProfileSaved(false); setEditingProfile(true) }}>Chỉnh sửa hồ sơ</button>}
            </div>
            {profileSaved && <div className="tf-notice tf-notice-success tf-profile-notice" role="status">
              <AuthIcon name="check" size={17} />Đã cập nhật hồ sơ.
            </div>}
            {profileError ? (
              <div className="tf-profile-notice">
                <p role="alert">{profileError}</p>
                <button type="button" className="tf-button tf-button-secondary"
                  onClick={() => { setProfileError(''); setRetry((current) => current + 1) }}>Thử lại</button>
              </div>
            ) : !profile ? <p className="tf-profile-notice" role="status">Đang tải thông tin cá nhân...</p> : editingProfile ? (
              <ProfileEditor profile={profile} onCancel={() => setEditingProfile(false)} onSaved={(data) => {
                setProfile(data)
                setEditingProfile(false)
                setProfileSaved(true)
              }} />
            ) : <dl className="tf-details">
              <div><dt>Họ và tên</dt><dd>{user.fullName}</dd></div>
              <div><dt>Số điện thoại</dt><dd>{profile.phoneNumber ?? 'Chưa điền'}</dd></div>
              <div><dt>Chức danh</dt><dd>{profile.jobTitle ?? 'Chưa điền'}</dd></div>
              <div><dt>Giới thiệu bản thân</dt><dd className="tf-profile-bio">{profile.bio ?? 'Chưa điền'}</dd></div>
            </dl>}
          </section>
          <div className="tf-account-secondary">
            <section className="tf-account-card" aria-labelledby="access-heading">
              <div className="tf-account-card-heading"><h2 id="access-heading"><AuthIcon name="shield" size={18} />Thông tin tài khoản</h2></div>
              <dl className="tf-details">
                <div><dt>Email đăng nhập</dt><dd>{user.email}</dd></div>
                {profile && <div><dt>Xác minh email</dt><dd>
                  <span className={`tf-badge${profile.emailVerifiedAt ? ' tf-badge-active tf-profile-active' : ''}`}>
                    {profile.emailVerifiedAt ? 'Đã xác minh' : 'Chưa xác minh'}
                  </span>
                </dd></div>}
                <div><dt>Vai trò hệ thống</dt><dd><span className="tf-badge">{user.role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'}</span></dd></div>
                <div><dt>Trạng thái</dt><dd><span className={`tf-badge${user.status === 'ACTIVE' ? ' tf-badge-active tf-profile-active' : ''}`}>{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}</span></dd></div>
                <div><dt>Mã người dùng</dt><dd>#{user.id}</dd></div>
              </dl>
            </section>
            <section className="tf-account-card" aria-labelledby="security-heading">
              <div className="tf-account-card-heading"><h2 id="security-heading"><AuthIcon name="lock" size={18} />Bảo mật tài khoản</h2></div>
              {profile?.canChangePassword === false ? <p className="tf-security-description">Bạn đang dùng tài khoản Google để đăng nhập. Tài khoản này chưa có mật khẩu TaskFlow.</p>
                : <>
                  <p className="tf-security-description">Bạn sẽ đăng nhập lại sau khi đổi mật khẩu.</p>
                  {editingPassword ? <PasswordChangeForm onCancel={() => setEditingPassword(false)} /> : (
                    <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={!profile}
                      onClick={() => setEditingPassword(true)}>Đổi mật khẩu</button>
                  )}
                </>}
            </section>
            <AccountSessions />
          </div>
        </div>
      </main>
    </AccountLayout>
  )
}
