import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { AuthIcon } from './AuthIcon'
import { PasswordField } from './AuthPage'
import { useAuth } from './authContext'
import { passwordFieldError, userErrorMessage } from './userApi'
import type { ProfileUpdate, UserProfile } from './userApi'

const profileInputs = [
  { field: 'fullName', id: 'profile-name', label: 'Họ và tên', hint: 'Từ 2 đến 100 ký tự.', type: 'text', autoComplete: 'name' },
  { field: 'phoneNumber', id: 'profile-phone', label: 'Số điện thoại (không bắt buộc)', hint: 'Chỉ bạn có thể xem. Nhập 7–15 chữ số, ví dụ +84 912 345 678.', type: 'tel', autoComplete: 'tel' },
  { field: 'jobTitle', id: 'profile-title', label: 'Chức danh (không bắt buộc)', hint: 'Tối đa 80 ký tự, ví dụ Điều phối dự án.', type: 'text', autoComplete: 'organization-title' },
  { field: 'bio', id: 'profile-bio', label: 'Giới thiệu bản thân (không bắt buộc)', hint: 'Giới thiệu ngắn về công việc của bạn, tối đa 300 ký tự.', type: 'textarea', autoComplete: 'off' },
] as const

type ProfileField = typeof profileInputs[number]['field']

export function ProfileEditor({ profile, onCancel, onSaved }: {
  profile: UserProfile
  onCancel: () => void
  onSaved: (profile: UserProfile) => void
}) {
  const { updateProfile } = useAuth()
  const [values, setValues] = useState<Record<ProfileField, string>>({
    fullName: profile.fullName,
    phoneNumber: profile.phoneNumber ?? '',
    jobTitle: profile.jobTitle ?? '',
    bio: profile.bio ?? '',
  })
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ProfileField, string>>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    const fullName = values.fullName.trim()
    const phoneInput = values.phoneNumber.trim()
    const phoneNumber = phoneInput.replace(/[ .()-]/g, '') || null
    const jobTitle = values.jobTitle.trim() || null
    const bio = values.bio.trim() || null
    setError('')

    const errors: typeof fieldErrors = {}
    if (!fullName) errors.fullName = 'Nhập họ và tên.'
    else if (fullName.length < 2 || fullName.length > 100 || fullName.includes('\u0000')) {
      errors.fullName = 'Họ và tên cần từ 2 đến 100 ký tự.'
    }
    if (phoneInput && (phoneInput.length > 40 || !/^\+?[0-9]{7,15}$/.test(phoneNumber ?? ''))) {
      errors.phoneNumber = 'Nhập số điện thoại từ 7 đến 15 chữ số, có thể bắt đầu bằng dấu +.'
    }
    if (jobTitle && (jobTitle.length > 80 || /[\r\n]/.test(jobTitle) || jobTitle.includes('\u0000'))) {
      errors.jobTitle = 'Nhập chức danh trên một dòng, tối đa 80 ký tự hợp lệ.'
    }
    if (bio && (bio.length > 300 || bio.includes('\u0000'))) {
      errors.bio = 'Phần giới thiệu cần tối đa 300 ký tự hợp lệ.'
    }
    setFieldErrors(errors)
    const firstError = profileInputs.find(({ field }) => errors[field])
    if (firstError) {
      form.querySelector<HTMLElement>(`#${firstError.id}`)?.focus()
      return
    }

    const input: ProfileUpdate = {}
    if (fullName !== profile.fullName) input.fullName = fullName
    if (phoneNumber !== profile.phoneNumber) input.phoneNumber = phoneNumber
    if (jobTitle !== profile.jobTitle) input.jobTitle = jobTitle
    if (bio !== profile.bio) input.bio = bio
    if (Object.keys(input).length === 0) {
      onCancel()
      return
    }

    setSaving(true)
    try {
      onSaved(await updateProfile(input))
    } catch (error) {
      setError(userErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="profile-editor" className="tf-auth-form tf-account-editor" noValidate aria-busy={saving} onSubmit={(event) => void submit(event)}>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      {profileInputs.map(({ field, id, label, hint, type, autoComplete }) => {
        const fieldError = fieldErrors[field]
        const attributes = {
          id, className: 'tf-profile-input', value: values[field], readOnly: saving,
          'aria-invalid': !!fieldError, 'aria-describedby': `${id}-message`,
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const value = event.target.value
            setValues((current) => ({ ...current, [field]: value }))
            setFieldErrors((current) => ({ ...current, [field]: undefined }))
          },
        }
        return <div className="tf-field" key={field}>
          <label htmlFor={id}>{label}</label>
          {type === 'textarea' ? <textarea {...attributes} rows={4} />
            : <input {...attributes} type={type} autoComplete={autoComplete} aria-required={field === 'fullName' || undefined} />}
          {fieldError
            ? <p className="tf-field-error" id={`${id}-message`} role="alert">{fieldError}</p>
            : <p className="tf-hint" id={`${id}-message`}>{hint}</p>}
        </div>
      })}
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

  if (!fields.newPassword) errors.newPassword = 'Nhập mật khẩu mới.'
  else if (fields.newPassword.length < 8) errors.newPassword = 'Mật khẩu mới cần ít nhất 8 ký tự.'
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
    setErrors((errors) => field === 'newPassword'
      ? { ...errors, newPassword: undefined, confirmNewPassword: undefined }
      : { ...errors, [field]: undefined })
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    setError('')
    const validation = validatePasswordChange(fields)
    setErrors(validation)
    const firstError = Object.keys(validation)[0]
    if (firstError) {
      form.querySelector<HTMLInputElement>(`#${firstError}`)?.focus()
      return
    }

    setSaving(true)
    try {
      await changePassword({ currentPassword: fields.currentPassword, newPassword: fields.newPassword })
    } catch (error) {
      const feedback = passwordFieldError(error)
      if (feedback) {
        setErrors({ [feedback.field]: feedback.message })
        form.querySelector<HTMLInputElement>(`#${feedback.field}`)?.focus()
      } else {
        setError(userErrorMessage(error))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="password-editor" className="tf-auth-form tf-account-editor" noValidate aria-busy={saving} onSubmit={(event) => void submit(event)}>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <PasswordField id="currentPassword" label="Mật khẩu hiện tại" autoComplete="current-password"
        value={fields.currentPassword} readOnly={saving} error={errors.currentPassword} update={(value) => update('currentPassword', value)} />
      <PasswordField id="newPassword" label="Mật khẩu mới" autoComplete="new-password"
        value={fields.newPassword} readOnly={saving} error={errors.newPassword} hint="Ít nhất 8 ký tự, tối đa 72 byte."
        update={(value) => update('newPassword', value)} />
      <PasswordField id="confirmNewPassword" label="Nhập lại mật khẩu mới" autoComplete="new-password"
        value={fields.confirmNewPassword} readOnly={saving} error={errors.confirmNewPassword} update={(value) => update('confirmNewPassword', value)} />
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Hủy</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Đang lưu...</> : 'Lưu mật khẩu'}
        </button>
      </div>
    </form>
  )
}
