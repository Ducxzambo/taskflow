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
    <AccountLayout area="Account" page="Profile">
      <main className="tf-account-main">
        <div className="tf-account-title tf-profile-heading">
          <UserAvatar fullName={user.fullName} size="large" />
          <div>
            <h1>My profile</h1>
            <p className="tf-profile-name">{user.fullName}</p>
          </div>
        </div>
        <div className="tf-account-grid">
          <section className="tf-account-card" aria-labelledby="profile-heading">
            <div className="tf-account-card-heading">
              <h2 id="profile-heading"><AuthIcon name="user" size={18} />Personal information</h2>
              {profile && !editingProfile && <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                onClick={() => { setProfileSaved(false); setEditingProfile(true) }}>Edit profile</button>}
            </div>
            {profileSaved && <div className="tf-notice tf-notice-success tf-profile-notice" role="status">
              <AuthIcon name="check" size={17} />Profile updated.
            </div>}
            {profileError ? (
              <div className="tf-profile-notice">
                <p role="alert">{profileError}</p>
                <button type="button" className="tf-button tf-button-secondary"
                  onClick={() => { setProfileError(''); setRetry((current) => current + 1) }}>Retry</button>
              </div>
            ) : !profile ? <p className="tf-profile-notice tf-inline-loading" role="status">Loading profile...</p> : editingProfile ? (
              <ProfileEditor profile={profile} onCancel={() => setEditingProfile(false)} onSaved={(data) => {
                setProfile(data)
                setEditingProfile(false)
                setProfileSaved(true)
              }} />
            ) : <dl className="tf-details">
              <div><dt>Full name</dt><dd>{user.fullName}</dd></div>
              <div><dt>Phone number</dt><dd>{profile.phoneNumber ?? 'Not provided'}</dd></div>
              <div><dt>Job title</dt><dd>{profile.jobTitle ?? 'Not provided'}</dd></div>
              <div><dt>Bio</dt><dd className="tf-profile-bio">{profile.bio ?? 'Not provided'}</dd></div>
            </dl>}
          </section>
          <div className="tf-account-secondary">
            <section className="tf-account-card" aria-labelledby="access-heading">
              <div className="tf-account-card-heading"><h2 id="access-heading"><AuthIcon name="shield" size={18} />Account information</h2></div>
              <dl className="tf-details">
                <div><dt>Sign-in email</dt><dd>{user.email}</dd></div>
                {profile && <div><dt>Email verification</dt><dd>
                  <span className={`tf-badge${profile.emailVerifiedAt ? ' tf-badge-active tf-profile-active' : ''}`}>
                    {profile.emailVerifiedAt ? 'Verified' : 'Unverified'}
                  </span>
                </dd></div>}
                <div><dt>System role</dt><dd><span className="tf-badge">{user.role === 'ADMIN' ? 'Administrator' : 'User'}</span></dd></div>
                <div><dt>Status</dt><dd><span className={`tf-badge${user.status === 'ACTIVE' ? ' tf-badge-active tf-profile-active' : ''}`}>{user.status === 'ACTIVE' ? 'Active' : 'Locked'}</span></dd></div>
                <div><dt>User ID</dt><dd>#{user.id}</dd></div>
              </dl>
            </section>
            <section className="tf-account-card" aria-labelledby="security-heading">
              <div className="tf-account-card-heading"><h2 id="security-heading"><AuthIcon name="lock" size={18} />Account security</h2></div>
              {profile?.canChangePassword === false ? <p className="tf-security-description">You sign in with Google. This account does not have a TaskFlow password.</p>
                : <>
                  <p className="tf-security-description">You will need to sign in again after changing your password.</p>
                  {editingPassword ? <PasswordChangeForm onCancel={() => setEditingPassword(false)} /> : (
                    <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={!profile}
                      onClick={() => setEditingPassword(true)}>Change password</button>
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
