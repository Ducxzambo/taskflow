import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { AuthIcon } from './AuthIcon'
import { PasswordField, PasswordRequirements } from './AuthPage'
import { currentPasswordFieldError, fullNameFieldError, newPasswordFieldError, passwordConfirmationError } from './authFormValidation'
import { useAuth } from './authContext'
import { passwordFieldError, rejectedProfileFields, userErrorMessage } from './userApi'
import type { ProfileUpdate, UserProfile } from './userApi'

const profileInputs = [
  { field: 'fullName', id: 'profile-name', label: 'Full name', hint: 'Between 2 and 100 characters.', type: 'text', autoComplete: 'name' },
  { field: 'phoneNumber', id: 'profile-phone', label: 'Phone number (optional)', hint: 'Visible only to you. Enter 7–15 digits, such as +84 912 345 678.', type: 'tel', autoComplete: 'tel' },
  { field: 'jobTitle', id: 'profile-title', label: 'Job title (optional)', hint: 'Up to 80 characters, for example Project Coordinator.', type: 'text', autoComplete: 'organization-title' },
  { field: 'bio', id: 'profile-bio', label: 'Bio (optional)', hint: 'Briefly describe your work in up to 300 characters.', type: 'textarea', autoComplete: 'off' },
] as const

type ProfileField = typeof profileInputs[number]['field']

const profileFieldMessages: Record<ProfileField, string> = {
  fullName: 'Use 2 to 100 characters for your full name.',
  phoneNumber: 'Enter 7 to 15 digits with an optional leading + and at most 40 characters in total.',
  jobTitle: 'Enter a job title on one line, up to 80 characters.',
  bio: 'Use up to 300 characters for your bio.',
}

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
  const [attempted, setAttempted] = useState(false)
  const [rejected, setRejected] = useState<string[]>([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const fullName = values.fullName.trim()
  const phoneInput = values.phoneNumber.trim()
  const phoneNumber = phoneInput.replace(/[ .()-]/g, '') || null
  const jobTitle = values.jobTitle.trim() || null
  const bio = values.bio.trim() || null
  const errors: Partial<Record<ProfileField, string>> = { fullName: fullNameFieldError(fullName) }
  if (phoneInput && (phoneInput.length > 40 || !/^\+?[0-9]{7,15}$/.test(phoneNumber ?? ''))) {
    errors.phoneNumber = profileFieldMessages.phoneNumber
  }
  if (jobTitle && (jobTitle.length > 80 || /[\r\n]/.test(jobTitle) || jobTitle.includes('\u0000'))) {
    errors.jobTitle = profileFieldMessages.jobTitle
  }
  if (bio && (bio.length > 300 || bio.includes('\u0000'))) {
    errors.bio = profileFieldMessages.bio
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    setError('')
    setAttempted(true)
    const firstError = profileInputs.find(({ field }) => errors[field] || rejected.includes(field))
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
      const fields = rejectedProfileFields(error)
      const first = profileInputs.find(({ field }) => fields.includes(field))
      if (first) {
        setRejected(fields)
        form.querySelector<HTMLElement>(`#${first.id}`)?.focus()
      } else {
        setError(userErrorMessage(error))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id="profile-editor" className="tf-auth-form tf-account-editor" noValidate aria-busy={saving} onSubmit={(event) => void submit(event)}>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      {profileInputs.map(({ field, id, label, hint, type, autoComplete }) => {
        const fieldError = rejected.includes(field) ? profileFieldMessages[field] : attempted ? errors[field] : undefined
        const attributes = {
          id, className: 'tf-profile-input', value: values[field], readOnly: saving,
          'aria-invalid': !!fieldError, 'aria-describedby': `${id}-message`,
          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const value = event.target.value
            setValues((current) => ({ ...current, [field]: value }))
            setRejected(current => current.filter(name => name !== field))
            setError('')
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

export function PasswordChangeForm({ onCancel }: { onCancel: () => void }) {
  const { changePassword } = useAuth()
  const [fields, setFields] = useState<PasswordFields>({ currentPassword: '', newPassword: '', confirmNewPassword: '' })
  const [attempted, setAttempted] = useState(false)
  const [serverErrors, setServerErrors] = useState<PasswordErrors>({})
  const validation = {
    currentPassword: currentPasswordFieldError(fields.currentPassword),
    newPassword: newPasswordFieldError(fields.newPassword, fields.currentPassword),
    confirmNewPassword: passwordConfirmationError(fields.newPassword, fields.confirmNewPassword),
    ...serverErrors,
  }
  const errors: PasswordErrors = attempted ? validation : {}
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field: keyof PasswordFields, value: string) {
    setFields((fields) => ({ ...fields, [field]: value }))
    setServerErrors(current => {
      if (field === 'currentPassword') return {}
      if (field === 'newPassword' && current.newPassword) return {}
      return current
    })
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = event.currentTarget
    setError('')
    setAttempted(true)
    const firstError = (['currentPassword', 'newPassword', 'confirmNewPassword'] as const).find(field => validation[field])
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
        setServerErrors({ [feedback.field]: feedback.message })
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
      <PasswordField id="currentPassword" label="Current password" autoComplete="current-password"
        hint="Enter your current TaskFlow password."
        value={fields.currentPassword} readOnly={saving} error={errors.currentPassword} update={(value) => update('currentPassword', value)} />
      <PasswordField id="newPassword" label="New password" autoComplete="new-password"
        value={fields.newPassword} readOnly={saving} error={errors.newPassword}
        hint={<PasswordRequirements value={fields.newPassword} currentPassword={fields.currentPassword} />}
        update={(value) => update('newPassword', value)} />
      <PasswordField id="confirmNewPassword" label="Confirm new password" autoComplete="new-password"
        hint="Re-enter your new password exactly as typed."
        value={fields.confirmNewPassword} readOnly={saving} error={errors.confirmNewPassword} update={(value) => update('confirmNewPassword', value)} />
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="submit" className="tf-button tf-button-primary" disabled={saving}>
          {saving ? <><span className="tf-spinner" />Saving...</> : 'Save password'}
        </button>
      </div>
    </form>
  )
}
