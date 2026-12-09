import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { alertsApi } from '../../api/endpoints'
import { useAssignableUsers } from '../../hooks/useUsers'
import { useToast } from '../../context/ToastContext'
import { levelToSeverity, SEVERITIES } from '../../constant/options'
import { Button, Field, Modal, Select, SeverityBadge } from '../ui'

// Select kiye hue alerts se ek case (backend: POST /api/alerts/create-ticket)
export function CaseFromAlertsModal({ open, alerts, onClose, onCreated }) {
  const navigate = useNavigate()
  const { addToast } = useToast()
  const { users, canAssign } = useAssignableUsers()
  const [form, setForm] = useState({ severity: '', assignedTo: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setForm({ severity: '', assignedTo: '' })
  }, [open])

  const summary = useMemo(() => {
    const top = alerts.reduce((m, a) => (a.ruleLevel > (m?.ruleLevel ?? -1) ? a : m), null)
    return {
      top,
      suggested: levelToSeverity(top?.ruleLevel ?? 0),
      agents: new Set(alerts.map((a) => a.agentName)).size,
      rules: new Set(alerts.map((a) => a.ruleId)).size,
      linked: alerts.filter((a) => a.ticketRef).length,
    }
  }, [alerts])

  const create = async () => {
    setSaving(true)
    try {
      const t = await alertsApi.createTicketFromMany({
        alertIds: alerts.map((a) => a._id),
        severity: form.severity || summary.suggested,
        assignedTo: form.assignedTo || undefined,
      })
      addToast(`Case ${t.ticketCode} opened from ${alerts.length} alert${alerts.length === 1 ? '' : 's'}`, 'success')
      onCreated?.()
      navigate(`/dashboard/cases/${t._id}`)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const n = alerts.length
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Open a case from ${n} alert${n === 1 ? '' : 's'}`}
      description="All selected alerts are linked to one new case."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={create} loading={saving} disabled={!n || summary.linked > 0}>
            Create case
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Alerts', n],
            ['Agents', summary.agents],
            ['Rules', summary.rules],
          ].map(([label, value]) => (
            <div key={label} className="tile px-3 py-2.5">
              <dt className="text-[12px] text-ink-muted">{label}</dt>
              <dd className="text-lg font-semibold tabular">{value}</dd>
            </div>
          ))}
        </dl>
        {summary.top && (
          <div className="rounded-lg border border-line px-3 py-2.5 text-[13px]">
            <p className="mb-1 text-[12px] text-ink-muted">Highest alert (becomes the case title)</p>
            <div className="flex items-start gap-2">
              <SeverityBadge value={summary.suggested} />
              <span className="min-w-0 flex-1">{summary.top.ruleDescription}</span>
            </div>
          </div>
        )}
        {summary.linked > 0 && (
          <p role="alert" className="rounded-lg bg-sev-high/10 px-3 py-2 text-[13px] text-sev-high">
            {summary.linked} selected alert{summary.linked === 1 ? ' already belongs' : 's already belong'} to a case. Unselect {summary.linked === 1 ? 'it' : 'them'} first.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Severity" hint={`Suggested: ${summary.suggested}`}>
            {(p) => <Select {...p} value={form.severity || summary.suggested} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))} options={SEVERITIES} />}
          </Field>
          {canAssign && (
            <Field label="Assign to">
              {(p) => (
                <Select
                  {...p}
                  value={form.assignedTo}
                  onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                  placeholder="Unassigned"
                  options={users.map((u) => ({ value: u._id, label: u.name }))}
                />
              )}
            </Field>
          )}
        </div>
      </div>
    </Modal>
  )
}
