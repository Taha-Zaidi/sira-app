import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ticketsApi } from '../../api/endpoints'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAssignableUsers } from '../../hooks/useUsers'
import { CATEGORIES, SEVERITIES, STAGES } from '../../constant/options'
import { hasRole, SOC_STAFF_ROLES } from '../../constant/roles'
import { Button, Drawer, Field, Input, Section, Select, Textarea } from '../ui'

const EMPTY = {
  title: '', description: '', severity: 'Medium', priority: 'Medium', stage: 'investigation',
  category: 'Other', assignedTo: '', analysisSummary: '', remediation: '', implementedRemediation: '',
}

/**
 * Video ka "Create Investigation" drawer: 1. Information, 2. Categorization, 3. Analysis, 4. Remediation.
 * Employee ko sirf zaroori fields (backend bhi baqi ignore karta hai).
 */
export function CreateCaseDrawer({ open, onClose, defaultStage = 'investigation', onCreated }) {
  const { user } = useAuth()
  const soc = hasRole(user, SOC_STAFF_ROLES)
  const { users, canAssign } = useAssignableUsers()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ ...EMPTY, stage: defaultStage })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [allOpen, setAllOpen] = useState(true)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const close = () => {
    setForm({ ...EMPTY, stage: defaultStage })
    setErrors({})
    onClose()
  }

  const submit = async (e) => {
    e?.preventDefault()
    const next = {}
    if (!form.title.trim()) next.title = 'Give the case a subject.'
    if (!form.description.trim()) next.description = 'Describe what happened.'
    setErrors(next)
    if (Object.keys(next).length) {
      setAllOpen(true)
      return
    }
    setSaving(true)
    try {
      const body = soc
        ? { ...form, assignedTo: form.assignedTo || undefined }
        : { title: form.title, description: form.description, severity: form.severity }
      const ticket = await ticketsApi.create(body)
      addToast(`Case ${ticket.ticketCode} created`, 'success')
      onCreated?.(ticket)
      close()
      navigate(`/dashboard/cases/${ticket._id}`)
    } catch (err) {
      addToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const title = soc ? (form.stage === 'incident' ? 'Create incident' : 'Create investigation') : 'Report an issue'

  return (
    <Drawer
      open={open}
      onClose={close}
      title={title}
      description={soc ? undefined : 'The SOC team is notified as soon as you submit.'}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            {title}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {soc && (
          <div className="flex justify-end">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAllOpen((o) => !o)}>
              {allOpen ? 'Collapse all sections' : 'Expand all sections'}
            </button>
          </div>
        )}

        <Section key={`info-${allOpen}`} title="1. Information" defaultOpen={allOpen}>
          <Field label="Subject" required error={errors.title}>
            {(p) => <Input {...p} value={form.title} onChange={set('title')} maxLength={300} placeholder="For example: Multiple failed logins on web-01" data-autofocus />}
          </Field>
          <Field label="Description" required error={errors.description}>
            {(p) => <Textarea {...p} value={form.description} onChange={set('description')} rows={4} placeholder="What did you see, where, and when?" />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Severity" required>
              {(p) => <Select {...p} value={form.severity} onChange={set('severity')} options={soc ? SEVERITIES : SEVERITIES.filter((s) => s !== 'Critical')} />}
            </Field>
            {soc && <Field label="Priority">{(p) => <Select {...p} value={form.priority} onChange={set('priority')} options={SEVERITIES} />}</Field>}
          </div>
        </Section>

        {soc && (
          <>
            <Section key={`2-${allOpen}`} title="2. Categorization" defaultOpen={allOpen}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Type">{(p) => <Select {...p} value={form.stage} onChange={set('stage')} options={STAGES} />}</Field>
                <Field label="Category">{(p) => <Select {...p} value={form.category} onChange={set('category')} options={CATEGORIES} />}</Field>
              </div>
              {canAssign && (
                <Field label="Assigned to" hint="Assigning moves the case to In progress.">
                  {(p) => (
                    <Select
                      {...p}
                      value={form.assignedTo}
                      onChange={set('assignedTo')}
                      placeholder="Unassigned"
                      options={users.map((u) => ({ value: u._id, label: `${u.name} (${u.role === 'SOCLead' ? 'lead' : 'analyst'})` }))}
                    />
                  )}
                </Field>
              )}
            </Section>
            <Section key={`3-${allOpen}`} title="3. Analysis summary" defaultOpen={allOpen}>
              <Field label="Summary" hint="Findings so far. You can edit this later on the case page.">
                {(p) => <Textarea {...p} value={form.analysisSummary} onChange={set('analysisSummary')} rows={4} />}
              </Field>
            </Section>
            <Section key={`4-${allOpen}`} title="4. Remediation" defaultOpen={allOpen}>
              <Field label="Remediation details">{(p) => <Textarea {...p} value={form.remediation} onChange={set('remediation')} rows={3} />}</Field>
              <Field label="Implemented remediation">
                {(p) => <Textarea {...p} value={form.implementedRemediation} onChange={set('implementedRemediation')} rows={3} />}
              </Field>
            </Section>
          </>
        )}
        <button type="submit" hidden />
      </form>
    </Drawer>
  )
}
