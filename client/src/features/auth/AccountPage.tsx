import { useState } from 'react'
import { PasswordChangeForm, ProfileEditor } from './AccountForms'
import { AccountLayout, UserAvatar } from './AccountLayout'
import { AuthIcon } from './AuthIcon'
import { useAuth } from './authContext'

export function AccountPage() {
  const { session } = useAuth()
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [editingPassword, setEditingPassword] = useState(false)
  if (session.status !== 'signedIn') return null

  const { user } = session

  return (
    <AccountLayout area="Account" page="Profile">
        <main className="tf-account-main">
          <div className="tf-account-title">
            <h1>My profile</h1>
            <p>Manage your personal information and TaskFlow account security.</p>
          </div>
          <div className="tf-account-grid">
            <section className="tf-account-card" aria-labelledby="profile-heading">
              <div className="tf-account-card-heading">
                <h2 id="profile-heading">Personal information</h2>
                {!editingProfile && <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                  onClick={() => { setProfileSaved(false); setEditingProfile(true) }}>Edit profile</button>}
              </div>
              <div className="tf-profile-identity">
                <UserAvatar fullName={user.fullName} size="large" />
                <div><p className="tf-profile-name">{user.fullName}</p><p className="tf-profile-email">{user.email}</p></div>
              </div>
              <dl className="tf-details">
                <div><dt>Full name</dt><dd>{user.fullName}</dd></div>
                <div><dt>Email</dt><dd>{user.email}</dd></div>
                <div><dt>User ID</dt><dd>#{user.id}</dd></div>
              </dl>
              {profileSaved && <div className="tf-notice tf-notice-success tf-profile-notice" role="status">
                <AuthIcon name="check" size={17} />Profile updated.
              </div>}
              {editingProfile && <ProfileEditor fullName={user.fullName} onCancel={() => setEditingProfile(false)}
                onSaved={() => { setEditingProfile(false); setProfileSaved(true) }} />}
            </section>
            <div className="tf-account-secondary">
              <section className="tf-account-card" aria-labelledby="access-heading">
                <div className="tf-access-heading"><h2 id="access-heading">Access</h2><AuthIcon name="shield" size={19} /></div>
                <dl className="tf-details tf-access-details">
                  <div><dt>System role</dt><dd><span className="tf-badge">{user.role === 'ADMIN' ? 'Administrator' : 'User'}</span></dd></div>
                  <div><dt>Status</dt><dd><span className="tf-badge tf-badge-active">{user.status === 'ACTIVE' ? 'Active' : 'Locked'}</span></dd></div>
                </dl>
              </section>
              <section className="tf-account-card" aria-labelledby="security-heading">
                <div className="tf-access-heading"><h2 id="security-heading">Account security</h2><AuthIcon name="lock" size={19} /></div>
                <p className="tf-security-description">You will sign in again after changing your password.</p>
                {editingPassword ? <PasswordChangeForm onCancel={() => setEditingPassword(false)} /> : (
                  <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                    onClick={() => setEditingPassword(true)}>Change password</button>
                )}
              </section>
            </div>
          </div>
        </main>
    </AccountLayout>
  )
}
