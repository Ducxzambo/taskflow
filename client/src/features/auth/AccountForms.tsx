import { useState } from 'react'
import type { FormEvent } from 'react'
import { AuthIcon } from './AuthIcon'
import { PasswordField } from './AuthPage'
import { useAuth } from './authContext'
import { userErrorMessage } from './userApi'

export function ProfileEditor({ fullName, onCancel, onSaved }: {
  fullName: string
  onCancel: () => void
  onSaved: () => void
}) {
  const { updateProfile } = useAuth()
  const [value, setValue] = useState(fullName)
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const name = value.trim()
    setError('')
    if (name.length < 2 || name.length > 100) {
      setFieldError('Enter a full name between 2 and 100 characters.')
      event.currentTarget.querySelector<HTMLInputElement>('#profile-name')?.focus()
      return
    }

    setSaving(true)
    try {
      await updateProfile(name)
      onSaved()
    } catch (error) {
      setError(userErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="profile-editor" className="tf-auth-form tf-account-editor" noValidate aria-busy={saving} onSubmit={(event) => void submit(event)}>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <div className="tf-field">
        <label htmlFor="profile-name">Full name</label>
        <div className="tf-input-wrap">
          <AuthIcon name="user" size={17} />
          <input id="profile-name" autoComplete="name" value={value} required
            aria-invalid={!!fieldError} aria-describedby={fieldError ? 'profile-name-error' : undefined}
            onChange={(event) => { setValue(event.target.value); setFieldError('') }} />
        </div>
        {fieldError && <p className="tf-field-error" id="profile-name-error">{fieldError}</p>}
      </div>
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Saving...</> : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

type PasswordFields = { currentPassword: string; newPassword: string; confirmNewPassword: string }
type PasswordErrors = Partial<Record<keyof PasswordFields, string>>

function validatePasswordChange(fields: PasswordFields) {
  const errors: PasswordErrors = {}
  const encoder = new TextEncoder()

  if (!fields.currentPassword) errors.currentPassword = 'Enter your current password.'
  else if (encoder.encode(fields.currentPassword).length > 72) errors.currentPassword = 'Password must not exceed 72 bytes.'

  if (fields.newPassword.length < 8) errors.newPassword = 'New password must contain at least 8 characters.'
  else if (encoder.encode(fields.newPassword).length > 72) errors.newPassword = 'Password must not exceed 72 bytes.'
  else if (fields.newPassword === fields.currentPassword) errors.newPassword = 'New password must be different from the current password.'

  if (!fields.confirmNewPassword) errors.confirmNewPassword = 'Confirm your new password.'
  else if (fields.confirmNewPassword !== fields.newPassword) errors.confirmNewPassword = 'Passwords do not match.'

  return errors
}

export function PasswordChangeForm({ onCancel }: { onCancel: () => void }) {
  const { changePassword } = useAuth()
  const [fields, setFields] = useState<PasswordFields>({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
  const [errors, setErrors] = useState<PasswordErrors>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field: keyof PasswordFields, value: string) {
    setFields((fields) => ({ ...fields, [field]: value }))
    setErrors((errors) => ({ ...errors, [field]: undefined }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    setError('')
    const validation = validatePasswordChange(fields)
    setErrors(validation)
    const firstError = Object.keys(validation)[0]
    if (firstError) {
      event.currentTarget.querySelector<HTMLInputElement>(`#${firstError}`)?.focus()
      return
    }

    setSaving(true)
    try {
      await changePassword({ currentPassword: fields.currentPassword, newPassword: fields.newPassword })
    } catch (error) {
      setError(userErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="password-editor" className="tf-auth-form tf-account-editor" noValidate aria-busy={saving} onSubmit={(event) => void submit(event)}>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <PasswordField id="currentPassword" label="Current password" autoComplete="current-password"
        value={fields.currentPassword} error={errors.currentPassword} update={(value) => update('currentPassword', value)} />
      <PasswordField id="newPassword" label="New password" autoComplete="new-password"
        value={fields.newPassword} error={errors.newPassword} hint="At least 8 characters, up to 72 bytes."
        update={(value) => update('newPassword', value)} />
      <PasswordField id="confirmNewPassword" label="Confirm new password" autoComplete="new-password"
        value={fields.confirmNewPassword} error={errors.confirmNewPassword} update={(value) => update('confirmNewPassword', value)} />
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Saving...</> : 'Save password'}
        </button>
      </div>
    </form>
  )
}
