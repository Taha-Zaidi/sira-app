import { cn } from '../../utils/cn'
import { ROLE_LABELS } from '../../constant/roles'
import { SEVERITY_TONE, STATUS_TONE, VERDICT_TONE } from '../../constant/options'

// Sab badges isi ek component se: rang `tone` (CSS variable) se
export function Badge({ tone = 'var(--color-ink-faint)', dot = false, className, children, title }) {
  return (
    <span className={cn('badge tone', className)} style={{ '--tone': tone }} title={title}>
      {dot && <span className="dot" style={{ background: 'currentColor' }} aria-hidden />}
      {children}
    </span>
  )
}

export const SeverityBadge = ({ value, className }) =>
  value ? (
    <Badge tone={SEVERITY_TONE[value]} className={className}>
      {value}
    </Badge>
  ) : null

export const StatusBadge = ({ value }) =>
  value ? (
    <Badge tone={STATUS_TONE[value]} dot>
      {value}
    </Badge>
  ) : null

export const StageBadge = ({ value }) => (
  <Badge tone={value === 'incident' ? 'var(--color-sev-critical)' : 'var(--color-brand)'}>
    {value === 'incident' ? 'Incident' : 'Investigation'}
  </Badge>
)

export const VerdictBadge = ({ value }) =>
  value ? (
    <Badge tone={VERDICT_TONE[value] || VERDICT_TONE.unknown} dot>
      {value.charAt(0).toUpperCase() + value.slice(1)}
    </Badge>
  ) : null

export const RoleBadge = ({ role }) => <Badge tone="var(--color-ink-muted)">{ROLE_LABELS[role] || role}</Badge>

// Rang ki dot + naam (dashboard ki severity lists mein)
export function SeverityDot({ value, className }) {
  return <span className={cn('dot', className)} style={{ background: SEVERITY_TONE[value] }} aria-hidden />
}
