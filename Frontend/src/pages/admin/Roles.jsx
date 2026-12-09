import { useState } from 'react'
import { HiCheck, HiMinus } from 'react-icons/hi2'
import { permissionsApi } from '../../api/endpoints'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ROLE_LABELS, ROLES } from '../../constant/roles'
import { FEATURES, FEATURE_GROUPS, EDITABLE_ROLES } from '../../constant/features'
import { cn } from '../../utils/cn'
import { Button, ErrorState, PageHeader, Panel, Skeleton, Tabs } from '../../components/ui'

const ORDER = [ROLES.SOC_LEAD, ROLES.SOC_ANALYST, ROLES.EMPLOYEE]
const ABOUT = {
  [ROLES.SUPER_ADMIN]: 'Set in the server .env file. Always has every feature — cannot be limited.',
  [ROLES.SOC_LEAD]: 'Runs the team: assigns cases and manages users.',
  [ROLES.SOC_ANALYST]: 'Investigates alerts and works the cases assigned to them.',
  [ROLES.EMPLOYEE]: 'Reports issues and follows their own cases.',
}

// Feature permission ek switch ki tarah: default / allowed / denied
function FeatureToggle({ state, onChange, disabled, label }) {
  const options = [
    { value: 'default', label: 'Default', title: 'Follow the role default' },
    { value: 'allow', label: 'Allow', title: 'Always allow' },
    { value: 'deny', label: 'Deny', title: 'Never allow' },
  ]
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-line bg-tile p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-pressed={state === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-6 rounded px-2 text-[11.5px] font-medium transition-colors disabled:opacity-40',
            state === o.value
              ? o.value === 'deny'
                ? 'bg-sev-critical text-white'
                : o.value === 'allow'
                  ? 'bg-brand text-white'
                  : 'bg-panel text-ink shadow-sm'
              : 'text-ink-faint hover:text-ink'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------------------------- Role matrix ---------------------------- */

function RoleMatrix({ data, canEdit, onSaved }) {
  const { addToast } = useToast()
  const [role, setRole] = useState(ROLES.SOC_ANALYST)
  const [draft, setDraft] = useState({}) // key -> 'default' | 'allow' | 'deny'
  const [saving, setSaving] = useState(false)

  const serverOverrides = data?.roles?.[role]?.overrides || {}
  const defaults = data?.roles?.[role]?.defaults || []
  const stateOf = (key) => draft[key] ?? (key in serverOverrides ? (serverOverrides[key] ? 'allow' : 'deny') : 'default')
  const dirty = Object.keys(draft).length > 0

  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }))

  const save = async () => {
    setSaving(true)
    try {
      const patch = Object.fromEntries(
        Object.entries(draft).map(([key, value]) => [key, value === 'default' ? null : value === 'allow'])
      )
      await permissionsApi.setRole(role, patch)
      setDraft({})
      addToast(`${ROLE_LABELS[role]} permissions saved. Anyone signed in picks them up within 30 seconds.`, 'success')
      onSaved()
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs items={ORDER.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} value={role} onChange={(r) => { setRole(r); setDraft({}) }} label="Role" />
        <div className="flex items-center gap-2">
          {dirty && (
            <Button variant="ghost" size="sm" onClick={() => setDraft({})}>
              Discard changes
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={save} loading={saving} disabled={!canEdit || !dirty}>
            {dirty ? `Save changes for ${ROLE_LABELS[role]}` : 'Saved'}
          </Button>
        </div>
      </div>

      <p className="mt-2 text-[12.5px] text-ink-muted">
        {ABOUT[role]} <span className="text-ink-faint">Default = as designed for this role.</span>
      </p>

      <div className="mt-4 space-y-4">
        {FEATURE_GROUPS.map((group) => (
          <Panel key={group} title={group} bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {FEATURES.filter((f) => f.group === group).map((f) => {
                const state = stateOf(f.key)
                const isDefaultOn = defaults.includes(f.key)
                return (
                  <li key={f.key} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium">{f.label}</p>
                    </div>
                    <FeatureToggle state={state} onChange={(v) => set(f.key, v)} disabled={!canEdit} label={`${f.label} for ${ROLE_LABELS[role]}`} />
                    <span className="w-16 text-right text-[11.5px] text-ink-faint">
                      {state === 'default' ? (isDefaultOn ? 'on' : 'off') : state === 'allow' ? 'allowed' : 'denied'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  )
}

/* -------------------------------- Page ------------------------------- */

export default function Roles() {
  const { can } = useAuth()
  const canEdit = can('permissions.manage')
  const { data, loading, error, reload } = useApi((signal) => permissionsApi.list(signal), [])
  const [tab, setTab] = useState('roles')

  if (loading && !data) return <Skeleton className="h-64" />
  if (error) {
    return (
      <Panel>
        <ErrorState error={error} onRetry={reload} />
      </Panel>
    )
  }

  return (
    <>
      <PageHeader
        title="Roles and permissions"
        description={canEdit ? 'Set what each role can do.' : 'What each role can do. Only a super admin can change this.'}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            items={[
              { value: 'roles', label: 'By role' },
              { value: 'overview', label: 'Overview' },
            ]}
            value={tab}
            onChange={setTab}
            label="Permission view"
          />
          <p className="text-[12px] text-ink-faint">Changes apply within 30 seconds. Super admin always has every feature.</p>
        </div>
      </PageHeader>

      {tab === 'roles' && <RoleMatrix data={data} canEdit={canEdit} onSaved={reload} />}
      {tab === 'overview' && (
        <Panel title="Who can do what now" bodyClassName="p-0">
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  {[ROLES.SUPER_ADMIN, ...EDITABLE_ROLES].map((r) => (
                    <th key={r} scope="col" className="text-center">
                      {ROLE_LABELS[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((f) => (
                  <tr key={f.key}>
                    <td className="min-w-[240px]">
                      {f.label}
                      <span className="ml-2 text-[11.5px] text-ink-faint">{f.group}</span>
                    </td>
                    {[ROLES.SUPER_ADMIN, ...ORDER].map((r) => {
                      const on = r === ROLES.SUPER_ADMIN || (data.roles?.[r]?.effective || []).includes(f.key)
                      return (
                        <td key={r} className="text-center">
                          {on ? <HiCheck className="inline text-lg text-ok" aria-label="Allowed" /> : <HiMinus className="inline text-ink-faint" aria-label="Not allowed" />}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  )
}
