import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useNotifications } from '../../context/NotificationContext'
import { authApi } from '../../api/endpoints'
import { Avatar, Button, Drawer, Field, Input, RoleBadge, Switch } from '../ui'

function NameForm({ user, onSaved }) {
  const [name, setName] = useState(user.name || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { addToast } = useToast()
  const locked = user.isEnvSuperAdmin || user.id === 'env-superadmin'

  const submit = async (e) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) return setError('Enter at least 2 characters.')
    setSaving(true)
    setError('')
    try {
      const updated = await authApi.updateProfile({ name: trimmed })
      onSaved({ name: updated?.name || trimmed })
      addToast('Profile saved', 'success')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name" error={error} hint={locked ? 'The super admin name is set in the server .env file.' : undefined}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} disabled={locked} maxLength={80} autoComplete="name" />}
      </Field>
      <Field label="Email">{(p) => <Input {...p} value={user.email || ''} disabled readOnly />}</Field>
      {!locked && (
        <Button type="submit" variant="primary" size="sm" loading={saving} disabled={name.trim() === user.name}>
          Save profile
        </Button>
      )}
    </form>
  )
}

function PasswordForm() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const next = {}
    if (!form.currentPassword) next.currentPassword = 'Enter your current password.'
    if (form.newPassword.length < 8) next.newPassword = 'Use at least 8 characters.'
    else if (form.newPassword === form.currentPassword) next.newPassword = 'Choose a password you have not used here.'
    if (form.confirm !== form.newPassword) next.confirm = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      await authApi.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword })
      setForm({ currentPassword: '', newPassword: '', confirm: '' })
      addToast('Password changed', 'success')
    } catch (err) {
      setErrors({ currentPassword: err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Field label="Current password" error={errors.currentPassword}>
        {(p) => <Input {...p} type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />}
      </Field>
      <Field label="New password" error={errors.newPassword} hint="At least 8 characters.">
        {(p) => <Input {...p} type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} />}
      </Field>
      <Field label="Confirm new password" error={errors.confirm}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />}
      </Field>
      <Button type="submit" size="sm" loading={saving}>
        Change password
      </Button>
    </form>
  )
}

export function ProfileDrawer({ open, onClose }) {
  const { user, updateUser } = useAuth()
  const { soundOn, toggleSound, desktopPermission, requestDesktopPermission } = useNotifications()
  if (!user) return null
  const envAdmin = user.isEnvSuperAdmin || user.id === 'env-superadmin'

  return (
    <Drawer open={open} onClose={onClose} title="Profile" size="sm">
      <div className="mb-6 flex items-center gap-3">
        <Avatar name={user.name} size={52} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold">{user.name}</p>
          <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
          <div className="mt-1.5">
            <RoleBadge role={user.role} />
          </div>
        </div>
      </div>

      <div className="space-y-7">
        <section>
          <h3 className="mb-3 text-[14px] font-semibold">Details</h3>
          <NameForm key={user.name} user={user} onSaved={updateUser} />
        </section>

        <section className="border-t border-line pt-6">
          <h3 className="mb-3 text-[14px] font-semibold">Notifications</h3>
          <div className="space-y-4">
            <Switch checked={soundOn} onChange={toggleSound} label="Sound" description="Play a short tone when a new notification arrives." />
            <Switch
              checked={desktopPermission === 'granted'}
              onChange={requestDesktopPermission}
              disabled={desktopPermission === 'granted' || desktopPermission === 'denied' || desktopPermission === 'unsupported'}
              label="Desktop alerts"
              description={
                desktopPermission === 'denied'
                  ? 'Blocked in this browser. Allow notifications in the site settings to turn this on.'
                  : desktopPermission === 'unsupported'
                    ? 'This browser does not support desktop notifications.'
                    : 'Show a system notification when this tab is in the background.'
              }
            />
          </div>
        </section>

        {!envAdmin && (
          <section className="border-t border-line pt-6">
            <h3 className="mb-3 text-[14px] font-semibold">Password</h3>
            <PasswordForm />
          </section>
        )}
      </div>
    </Drawer>
  )
}
