import { Link } from 'react-router-dom'
import { SEVERITIES, SEVERITY_TONE } from '../../constant/options'
import { formatNumber } from '../../utils/format'
import { cn } from '../../utils/cn'

/**
 * Severity spectrum: ek patli bar jis mein Critical → Low ka hissa.
 * Yeh dashboard ka signature element hai: ek nazar mein pata chalta hai ke dabav kahan hai.
 */
export function SeveritySpectrum({ counts = {}, className, height = 6 }) {
  const total = SEVERITIES.reduce((s, k) => s + (counts[k] || 0), 0)
  return (
    <div
      className={cn('flex w-full gap-[2px] overflow-hidden rounded-full bg-raised', className)}
      style={{ height }}
      role="img"
      aria-label={total ? SEVERITIES.map((k) => `${k} ${counts[k] || 0}`).join(', ') : 'No items'}
    >
      {total > 0 &&
        SEVERITIES.map((k) =>
          counts[k] ? (
            <span key={k} style={{ flexGrow: counts[k], background: SEVERITY_TONE[k] }} className="min-w-[3px] transition-[flex-grow] duration-500" />
          ) : null
        )}
    </div>
  )
}

function SeverityList({ counts = {}, linkFor, className }) {
  return (
    <ul className={cn('w-full space-y-1', className)}>
      {SEVERITIES.map((k) => {
        const inner = (
          <>
            <span className="flex items-center gap-2">
              <span className="dot" style={{ background: SEVERITY_TONE[k] }} aria-hidden />
              {k}
            </span>
            <span className="font-medium text-ink tabular">{formatNumber(counts[k] || 0)}</span>
          </>
        )
        const cls = 'flex items-center justify-between border-b border-line/70 py-1 text-[12.5px] text-ink-muted'
        return (
          <li key={k}>
            {linkFor ? (
              <Link to={linkFor(k)} className={cn(cls, 'rounded-sm hover:text-ink')}>
                {inner}
              </Link>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Dashboard ka count tile: bara number + spectrum + severity list.
 * `to` diya ho to number link ban jata hai (filter laga hua list page).
 */
export function CountTile({ label, total = 0, counts, to, linkFor, loading, accent }) {
  const number = (
    <span className={cn('block text-[40px] font-semibold leading-none tracking-[-0.03em] tabular', !total && 'text-ink-faint')}>
      {loading ? '–' : formatNumber(total)}
    </span>
  )
  return (
    <div className="tile flex flex-col gap-4 p-4 sm:flex-row sm:items-stretch">
      <div className="flex min-w-[8.5rem] flex-col justify-between gap-3">
        <span className="flex items-center gap-2 text-[13px] font-medium text-ink-muted">
          {accent && <span className="h-3 w-[3px] rounded-full" style={{ background: accent }} aria-hidden />}
          {label}
        </span>
        {to ? (
          <Link to={to} className="w-fit rounded hover:text-brand" aria-label={`${label}: ${total}. Open list`}>
            {number}
          </Link>
        ) : (
          number
        )}
        <SeveritySpectrum counts={counts} />
      </div>
      <SeverityList counts={counts} linkFor={linkFor} className="sm:border-l sm:border-line sm:pl-4" />
    </div>
  )
}

/**
 * Risk score ring (video ka "SIRP Score"). 0-100, rang score ke hisaab se.
 */
export function ScoreRing({ score = 0, size = 112, label = 'Risk score' }) {
  const s = Math.max(0, Math.min(100, Math.round(score)))
  const r = 44
  const c = 2 * Math.PI * r
  const tone =
    s >= 75 ? SEVERITY_TONE.Critical : s >= 50 ? SEVERITY_TONE.High : s >= 25 ? SEVERITY_TONE.Medium : SEVERITY_TONE.Low
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${label}: ${s} out of 100`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${(s / 100) * c} ${c}`}
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dasharray 700ms cubic-bezier(.2,.8,.2,1)' }}
        />
        <text x="50" y="49" textAnchor="middle" fontSize="26" fontWeight="600" fill="var(--color-ink)" dominantBaseline="middle">
          {s}
        </text>
        <text x="50" y="68" textAnchor="middle" fontSize="8.5" fill="var(--color-ink-faint)">
          of 100
        </text>
      </svg>
      <figcaption className="text-[12.5px] text-ink-muted">{label}</figcaption>
    </figure>
  )
}
