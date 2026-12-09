import { useMemo, useState } from 'react'
import { useElementSize } from '../../hooks/useElementSize'
import { SEVERITY_TONE } from '../../constant/options'
import { formatNumber } from '../../utils/format'

const STACK = [
  { key: 'low', label: 'Low', color: SEVERITY_TONE.Low },
  { key: 'medium', label: 'Medium', color: SEVERITY_TONE.Medium },
  { key: 'high', label: 'High', color: SEVERITY_TONE.High },
  { key: 'critical', label: 'Critical', color: SEVERITY_TONE.Critical },
]

// 0, 5, 10... jaisi saaf ticks
function niceMax(v) {
  if (v <= 4) return 4
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
}

/**
 * Severity-stacked bar chart (video ke Incident Management wale monthly bars).
 * data: [{ label, total, critical, high, medium, low }]
 * Koi library nahi: halka SVG, container ki chaurai par khud fit.
 */
export function SeverityBarChart({ data = [], height = 220, ariaLabel = 'Bar chart' }) {
  const [ref, { width }] = useElementSize()
  const [hover, setHover] = useState(null)
  const pad = { top: 18, right: 8, bottom: 30, left: 36 }
  const max = useMemo(() => niceMax(Math.max(0, ...data.map((d) => d.total || 0))), [data])
  const innerW = Math.max(0, width - pad.left - pad.right)
  const innerH = height - pad.top - pad.bottom
  const slot = data.length ? innerW / data.length : 0
  const barW = Math.max(4, Math.min(38, slot * 0.58))
  const y = (v) => pad.top + innerH - (v / max) * innerH
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max]
  const showEvery = slot < 34 ? Math.ceil(34 / Math.max(slot, 1)) : 1

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray={t ? '3 4' : undefined} />
              <text x={pad.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--color-ink-faint)">
                {formatNumber(Math.round(t))}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = pad.left + slot * i + slot / 2
            let acc = 0
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${d.label}: ${d.total}`}
                className="outline-none"
              >
                <rect x={cx - slot / 2} y={pad.top} width={slot} height={innerH} fill={hover === i ? 'var(--color-brand-soft)' : 'transparent'} />
                {STACK.map((s) => {
                  const v = d[s.key] || 0
                  if (!v) return null
                  const y0 = y(acc)
                  acc += v
                  const y1 = y(acc)
                  return <rect key={s.key} x={cx - barW / 2} y={y1} width={barW} height={Math.max(1, y0 - y1)} fill={s.color} rx="1.5" />
                })}
                {d.total > 0 && (
                  <text x={cx} y={y(d.total) - 6} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-ink-muted)">
                    {formatNumber(d.total)}
                  </text>
                )}
                {i % showEvery === 0 && (
                  <text x={cx} y={height - 10} textAnchor="middle" fontSize="11" fill="var(--color-ink-faint)">
                    {d.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute z-10 min-w-36 rounded-md border border-line bg-panel px-3 py-2 text-[12px] shadow-pop"
          style={{
            left: Math.min(Math.max(8, pad.left + slot * hover + slot / 2 - 72), Math.max(8, width - 152)),
            top: 4,
          }}
        >
          <p className="mb-1 font-semibold text-ink">{data[hover].label}</p>
          {[...STACK].reverse().map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-4 text-ink-muted">
              <span className="flex items-center gap-1.5">
                <span className="dot" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tabular text-ink">{formatNumber(data[hover][s.key] || 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

export function ChartLegend({ className }) {
  return (
    <div className={`flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted ${className || ''}`}>
      {[...STACK].reverse().map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="dot" style={{ background: s.color }} aria-hidden />
          {s.label}
        </span>
      ))}
    </div>
  )
}
