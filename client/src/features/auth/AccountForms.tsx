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
      setFieldError('Nhập họ và tên từ 2 đến 100 ký tự.')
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
        <label htmlFor="profile-name">Họ và tên</label>
        <div className="tf-input-wrap">
          <AuthIcon name="user" size={17} />
          <input id="profile-name" autoComplete="name" value={value} required
            aria-invalid={!!fieldError} aria-describedby={fieldError ? 'profile-name-error' : undefined}
            onChange={(event) => { setValue(event.target.value); setFieldError('') }} />
        </div>
        {fieldError && <p className="tf-field-error" id="profile-name-error">{fieldError}</p>}
      </div>
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Hủy</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Đang lưu...</> : 'Lưu thay đổi'}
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

  if (!fields.currentPassword) errors.currentPassword = 'Nhập mật khẩu hiện tại.'
  else if (encoder.encode(fields.currentPassword).length > 72) errors.currentPassword = 'Mật khẩu không được vượt quá 72 byte.'

  if (fields.newPassword.length < 8) errors.newPassword = 'Mật khẩu mới cần ít nhất 8 ký tự.'
  else if (encoder.encode(fields.newPassword).length > 72) errors.newPassword = 'Mật khẩu không được vượt quá 72 byte.'
  else if (fields.newPassword === fields.currentPassword) errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.'

  if (!fields.confirmNewPassword) errors.confirmNewPassword = 'Nhập lại mật khẩu mới.'
  else if (fields.confirmNewPassword !== fields.newPassword) errors.confirmNewPassword = 'Mật khẩu nhập lại chưa khớp.'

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
      <PasswordField id="currentPassword" label="Mật khẩu hiện tại" autoComplete="current-password"
        value={fields.currentPassword} error={errors.currentPassword} update={(value) => update('currentPassword', value)} />
      <PasswordField id="newPassword" label="Mật khẩu mới" autoComplete="new-password"
        value={fields.newPassword} error={errors.newPassword} hint="Ít nhất 8 ký tự, tối đa 72 byte."
        update={(value) => update('newPassword', value)} />
      <PasswordField id="confirmNewPassword" label="Nhập lại mật khẩu mới" autoComplete="new-password"
        value={fields.confirmNewPassword} error={errors.confirmNewPassword} update={(value) => update('confirmNewPassword', value)} />
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Hủy</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Đang lưu...</> : 'Lưu mật khẩu'}
        </button>
      </div>
    </form>
  )
}
