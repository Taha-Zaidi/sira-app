import { HiOutlineArrowDownTray, HiOutlineMagnifyingGlass, HiOutlineDocumentText } from 'react-icons/hi2'
import { auditApi } from '../../api/endpoints'
import { useApi } from '../../hooks/useApi'
import { useDebounce } from '../../hooks/useDebounce'
import { useQueryState } from '../../hooks/useQueryState'
import { useToast } from '../../context/ToastContext'
import { ROLE_LABELS } from '../../constant/roles'
import { downloadBlob, formatDateTime, formatNumber } from '../../utils/format'
import { Badge, Button, DataTable, DateRange, EmptyState, FilterSelect, Input } from '../../components/ui'

// action code -> parhne layak jumla
const ACTION_LABEL = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Sign-in failed',
  'auth.password_changed': 'Changed password',
  'auth.password_change_failed': 'Password change failed',
  'user.created': 'Added user',
  'user.activated': 'Turned on user',
  'user.deactivated': 'Turned off user',
  'user.profile_updated': 'Updated profile',
  'ticket.created': 'Created case',
  'ticket.auto_created': 'Case auto-created',
  'ticket.created_from_alert': 'Created case from alert',
  'ticket.status_changed': 'Changed case status',
  'ticket.severity_changed': 'Changed case severity',
  'ticket.assigned': 'Assigned case',
  'ticket.comment_added': 'Added note',
  'ticket.enrichment_rerun': 'Re-checked threat intel',
  'ticket.updated': 'Edited case',
  'ticket.stage_changed': 'Changed case stage',
  'ticket.bulk_status_changed': 'Bulk status change',
  'ticket.exported': 'Exported cases',
  'threat_intel.lookup': 'Threat intel lookup',
  'threat_intel.ticket_created': 'Created threat intel case',
  'audit.exported': 'Exported audit log',
  'alert.exported': 'Exported alerts',
  'report.exported': 'Exported report',
  'report.client_exported': 'Sent a client report',
  'settings.updated': 'Changed system settings',
  'permissions.role_updated': 'Changed role permissions',
  'permissions.user_updated': 'Changed one person\'s access',
}

const REASON = {
  wrong_password: 'Wrong password',
  wrong_password_env_admin: 'Wrong password',
  unknown_user: 'Unknown email',
  inactive_account: 'Account turned off',
  wrong_current_password: 'Wrong current password',
}

// User agent se chhota naam: "Chrome on Windows"
function shortAgent(ua = '') {
  if (!ua) return '—'
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl|node|python/i.test(ua) ? 'Script' : 'Browser'
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}

function detailText(l) {
  const d = l.details || {}
  if (d.reason) return REASON[d.reason] || d.reason
  if (d.from !== undefined && d.to !== undefined) return `${d.from ?? 'none'} to ${d.to}`
  if (d.fields) return d.fields.join(', ')
  if (d.rows !== undefined) return `${formatNumber(d.rows)} rows`
  if (d.verdict) return `${d.type || ''} ${d.verdict}`.trim()
  return ''
}

const DEFAULTS = { q: '', result: '', from: '', to: '', page: 1, limit: 20 }

function Summary() {
  const { data } = useApi((signal) => auditApi.summary(signal), [])
  if (!data) return null
  const items = [
    { label: 'Events', value: data.total },
    { label: 'Sign-ins', value: data.logins },
    { label: 'Failed sign-ins', value: data.failedLogins, warn: data.failedLogins > 0 },
    { label: 'Case changes', value: data.ticketChanges },
  ]
  return (
    <div className="mb-4">
      <p className="mb-2 text-[12.5px] text-ink-faint">Last 24 hours</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="tile p-3.5">
            <p className="text-[12.5px] text-ink-muted">{i.label}</p>
            <p className={`mt-1 text-[22px] font-semibold tabular ${i.warn ? 'text-sev-high' : ''}`}>{formatNumber(i.value)}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Logs({ title, description, fixed, showSummary }) {
  const [f, setF, reset] = useQueryState(DEFAULTS)
  const q = useDebounce(f.q)
  const params = { ...f, q, ...fixed }
  const { data, loading, error, reload } = useApi((signal) => auditApi.list(params, signal), [JSON.stringify(params)])
  const { addToast } = useToast()
  const active = ['q', 'result', 'from', 'to'].filter((k) => f[k]).length

  const exportCsv = async () => {
    try {
      const { blob, filename } = await auditApi.exportCsv({ ...params, page: undefined, limit: undefined })
      downloadBlob(blob, filename)
    } catch (err) {
      addToast(err.message, 'error')
    }
  }

  const columns = [
    { key: 'time', header: 'Time', render: (l) => <span className="whitespace-nowrap text-ink-muted tabular">{formatDateTime(l.createdAt)}</span> },
    {
      key: 'actor',
      header: 'User',
      hideable: false,
      render: (l) => (
        <div className="min-w-[170px]">
          <p className="font-medium">{l.actorName}</p>
          <p className="text-[12px] text-ink-faint">{l.actorEmail || ROLE_LABELS[l.actorRole] || l.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Activity',
      render: (l) => (
        <div className="min-w-[180px]">
          <p>{ACTION_LABEL[l.action] || l.action}</p>
          {(l.targetLabel || detailText(l)) && (
            <p className="text-[12px] text-ink-faint">
              {[l.targetLabel, detailText(l)].filter(Boolean).join(', ')}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'result',
      header: 'Result',
      render: (l) => (
        <Badge tone={l.result === 'failure' ? 'var(--color-sev-critical)' : 'var(--color-ok)'} dot>
          {l.result === 'failure' ? 'Failed' : 'OK'}
        </Badge>
      ),
    },
    { key: 'ip', header: 'IP address', hideBelow: 'md', render: (l) => <span className="font-mono text-[12px] text-ink-muted">{l.ip || '—'}</span> },
    { key: 'agent', header: 'Device', hideBelow: 'lg', render: (l) => <span className="whitespace-nowrap text-ink-muted" title={l.userAgent || ''}>{shortAgent(l.userAgent)}</span> },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink-muted">{description}</p>
        <Button icon={HiOutlineArrowDownTray} onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      {showSummary && <Summary />}

      <div className="panel mb-4 flex flex-col gap-2 p-2.5 md:flex-row md:flex-wrap md:items-center">
        <Input icon={HiOutlineMagnifyingGlass} type="search" placeholder="Search user, case ID or action" aria-label="Search logs" value={f.q} onChange={(e) => setF({ q: e.target.value })} className="w-full md:w-72" />
        {!fixed.result && (
          <FilterSelect label="Result" value={f.result} onChange={(v) => setF({ result: v })} options={[{ value: 'success', label: 'OK' }, { value: 'failure', label: 'Failed' }]} />
        )}
        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          <DateRange from={f.from} to={f.to} onChange={(r) => setF(r)} className="w-full sm:w-auto" />
          {active > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
              Clear filters ({active})
            </button>
          )}
        </div>
      </div>

      <DataTable
        rowKey={(l) => l._id}
        columns={columns}
        rows={data?.logs || []}
        loading={loading}
        error={error}
        onRetry={reload}
        storageKey={`logs-${title}`}
        pagination={data?.pagination}
        onPage={(page) => setF({ page }, { resetPage: false })}
        onLimit={(limit) => setF({ limit })}
        empty={<EmptyState icon={HiOutlineDocumentText} title={active ? 'No entries match these filters' : 'No entries yet'} />}
      />
    </>
  )
}
