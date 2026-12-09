import { useMemo, useState } from 'react'
import { HiOutlineMagnifyingGlass, HiOutlineUserPlus, HiOutlineUsers, HiOutlineSparkles } from 'react-icons/hi2'
import { authApi } from '../../api/endpoints'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CREATABLE_ROLES, ROLE_LABELS } from '../../constant/roles'
import { formatDate } from '../../utils/format'
import { Avatar, Badge, Button, ConfirmDialog, DataTable, EmptyState, Field, FilterSelect, Input, Modal, PageHeader, RoleBadge, Select } from '../../components/ui'

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Mazboot temporary password (crypto random), user baad mein khud badal le
function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  const bytes = crypto.getRandomValues(new Uint32Array(16))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

function CreateUserModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'SOCAnalyst', password: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const close = () => {
    setForm({ name: '', email: '', role: 'SOCAnalyst', password: '' })
    setErrors({})
    onClose()
  }

  const submit = async (e) => {
    e?.preventDefault()
    const next = {}
    if (form.name.trim().length < 2) next.name = 'Enter the full name.'
    if (!EMAIL_RX.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      await authApi.createUser({ ...form, name: form.name.trim(), email: form.email.trim() })
      addToast(`${form.name.trim()} can now sign in`, 'success')
      onCreated()
      close()
    } catch (err) {
      if (err.statusCode === 409) setErrors({ email: 'An account with this email already exists.' })
      else addToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add user"
      description="Share the temporary password privately. They can change it from their profile."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            Add user
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" required error={errors.name}>
          {(p) => <Input {...p} value={form.name} onChange={set('name')} autoComplete="off" data-autofocus />}
        </Field>
        <Field label="Work email" required error={errors.email}>
          {(p) => <Input {...p} type="email" value={form.email} onChange={set('email')} autoComplete="off" />}
        </Field>
        <Field label="Role" required>
          {(p) => <Select {...p} value={form.role} onChange={set('role')} options={CREATABLE_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />}
        </Field>
        <Field label="Temporary password" required error={errors.password}>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} className="flex-1 font-mono" value={form.password} onChange={set('password')} autoComplete="new-password" />
              <Button icon={HiOutlineSparkles} onClick={() => setForm((f) => ({ ...f, password: generatePassword() }))}>
                Generate
              </Button>
            </div>
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

export default function Users() {
  const { user: me } = useAuth()
  const { data, loading, error, reload, setData } = useApi((signal) => authApi.listUsers(signal), [])
  const { addToast } = useToast()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data || []).filter(
      (u) => (!role || u.role === role) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    )
  }, [data, query, role])

  const toggle = async () => {
    const u = confirm
    setBusy(true)
    try {
      const updated = await authApi.setUserStatus(u._id, !u.isActive)
      setData((list) => list.map((x) => (x._id === u._id ? { ...x, isActive: updated.isActive } : x)))
      addToast(`${u.name} ${updated.isActive ? 'can sign in again' : 'is turned off and signed out of live updates'}`, 'success')
      setConfirm(null)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: 'Name',
      hideable: false,
      render: (u) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <Avatar name={u.name} size={32} />
          <div className="min-w-0">
            <p className="truncate font-medium">{u.name}</p>
            <p className="truncate text-[12px] text-ink-faint">{u.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (u) => <RoleBadge role={u.role} /> },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <Badge tone={u.isActive ? 'var(--color-ok)' : 'var(--color-ink-faint)'} dot>
          {u.isActive ? 'Active' : 'Turned off'}
        </Badge>
      ),
    },
    { key: 'created', header: 'Added', hideBelow: 'md', render: (u) => <span className="text-ink-muted">{formatDate(u.createdAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      hideable: false,
      render: (u) =>
        String(u._id) === String(me?._id || me?.id) ? (
          <span className="text-[12px] text-ink-faint">You</span>
        ) : (
          <button type="button" className={u.isActive ? 'btn btn-ghost btn-sm' : 'btn btn-secondary btn-sm'} onClick={() => setConfirm(u)}>
            {u.isActive ? 'Turn off' : 'Turn on'}
          </button>
        ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Users"
        description={data ? `${data.filter((u) => u.isActive).length} active of ${data.length} people who can sign in.` : 'People who can sign in.'}
        actions={
          <Button variant="primary" icon={HiOutlineUserPlus} onClick={() => setCreating(true)}>
            Add user
          </Button>
        }
      />

      <div className="panel mb-4 flex flex-wrap items-center gap-2 p-2.5">
        <Input icon={HiOutlineMagnifyingGlass} type="search" placeholder="Search name or email" aria-label="Search users" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full sm:w-72" />
        <FilterSelect label="Role" value={role} onChange={setRole} options={CREATABLE_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={reload}
        empty={
          <EmptyState
            icon={HiOutlineUsers}
            title={data?.length ? 'Nobody matches this search' : 'No users yet'}
            description={data?.length ? undefined : 'Add your SOC team so they can sign in and take cases.'}
          />
        }
      />

      <CreateUserModal open={creating} onClose={() => setCreating(false)} onCreated={reload} />
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={toggle}
        loading={busy}
        danger={confirm?.isActive}
        title={confirm?.isActive ? `Turn off ${confirm?.name}?` : `Turn on ${confirm?.name}?`}
        confirmLabel={confirm?.isActive ? 'Turn off' : 'Turn on'}
        message={
          confirm?.isActive
            ? 'They will not be able to sign in, and their live notifications stop right away. Their cases stay as they are.'
            : 'They will be able to sign in again with their existing password.'
        }
      />
    </>
  )
}
