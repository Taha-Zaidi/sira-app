import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  HiArrowRight,
  HiBars3,
  HiCheck,
  HiOutlineBellAlert,
  HiOutlineBolt,
  HiOutlineChartBarSquare,
  HiOutlineClipboardDocumentCheck,
  HiOutlineCloudArrowUp,
  HiOutlineCpuChip,
  HiOutlineDocumentText,
  HiOutlineEnvelope,
  HiOutlineEye,
  HiOutlineFingerPrint,
  HiOutlineGlobeAlt,
  HiOutlineKey,
  HiOutlineLockClosed,
  HiOutlineMagnifyingGlass,
  HiOutlineRectangleStack,
  HiOutlineServerStack,
  HiOutlineShieldCheck,
  HiOutlineShieldExclamation,
  HiOutlineSquares2X2,
  HiOutlineUserGroup,
  HiOutlineWrenchScrewdriver,
  HiXMark,
} from 'react-icons/hi2'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { defaultRouteFor } from '../constant/roles'
import { cn } from '../utils/cn'

// Apna asli contact email yahan likhein (abhi placeholder hai)
const CONTACT_EMAIL = 'soc@sira.example'

const NAV = [
  ['Services', '#services'],
  ['How it works', '#how-it-works'],
  ['Get started', '#get-started'],
  ['Case study', '#case-study'],
]

const SEV = {
  Critical: 'var(--color-sev-critical)',
  High: 'var(--color-sev-high)',
  Medium: 'var(--color-sev-medium)',
  Low: 'var(--color-sev-low)',
}

/* ------------------------------------------------------------------ */
/* Chhote building blocks                                              */
/* ------------------------------------------------------------------ */

// Scroll par halka sa upar aa kar dikhna
function Reveal({ children, className, delay = 0, as: Tag = 'div' }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return undefined
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn('transition-all duration-700 ease-out', shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0', className)}
    >
      {children}
    </Tag>
  )
}

function Eyebrow({ children }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 font-mono text-[11.5px] uppercase tracking-[0.14em] text-brand">
      {children}
    </span>
  )
}

function SectionHead({ eyebrow, title, text, center = true }) {
  return (
    <Reveal className={cn('max-w-2xl', center && 'mx-auto text-center')}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-4 text-[28px] font-semibold leading-tight tracking-tight sm:text-[38px]">{title}</h2>
      {text && <p className="mt-4 text-[15px] leading-relaxed text-ink-muted sm:text-[16.5px]">{text}</p>}
    </Reveal>
  )
}

function GradientText({ children }) {
  return (
    <span className="bg-gradient-to-r from-[#3b8ef0] via-[#5fb6ff] to-[#3dd68c] bg-clip-text text-transparent">{children}</span>
  )
}

function LiveDot({ color = 'var(--color-sev-low)' }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: color }} />
      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
    </span>
  )
}

// Peeche ka grid + glow
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 30%, black 10%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 30%, black 10%, transparent 75%)',
        }}
      />
      <div className="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-[#3b8ef0]/20 blur-[120px]" />
      <div className="absolute right-[-120px] top-[320px] h-[320px] w-[320px] rounded-full bg-[#3dd68c]/10 blur-[100px]" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */

function Header({ consoleHref, consoleLabel }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-colors duration-300',
        scrolled || open ? 'border-b border-line bg-base/85 backdrop-blur-xl' : 'border-b border-transparent'
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <a href="#top" className="text-[17px]" aria-label="SIRA home">
          <Logo />
        </a>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {NAV.map(([label, href]) => (
            <a key={href} href={href} className="rounded-md px-3 py-2 text-[13.5px] text-ink-muted transition-colors hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href="#contact" className="btn btn-ghost hidden sm:inline-flex">
            Contact
          </a>
          <Link to={consoleHref} className="btn btn-primary hidden sm:inline-flex">
            {consoleLabel}
            <HiArrowRight aria-hidden />
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <HiXMark className="text-xl" aria-hidden /> : <HiBars3 className="text-xl" aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Sections" className="border-t border-line px-4 pb-5 pt-2 md:hidden animate-fade-in">
          {NAV.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block rounded-md px-2 py-3 text-[15px] text-ink-muted hover:bg-tile hover:text-ink">
              {label}
            </a>
          ))}
          <a href="#contact" onClick={() => setOpen(false)} className="block rounded-md px-2 py-3 text-[15px] text-ink-muted hover:bg-tile hover:text-ink">
            Contact
          </a>
          <Link to={consoleHref} className="btn btn-primary mt-3 h-11 w-full">
            {consoleLabel}
            <HiArrowRight aria-hidden />
          </Link>
        </nav>
      )}
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Hero + console preview                                              */
/* ------------------------------------------------------------------ */

const FEED = [
  { sev: 'Critical', rule: 'Ransomware file pattern detected', agent: 'fin-srv-02', cat: 'Malware' },
  { sev: 'High', rule: 'SSH brute force: 48 failed logins', agent: 'web-01', cat: 'Brute Force' },
  { sev: 'Medium', rule: 'IP 185.220.x.x seen on AbuseIPDB (97%)', agent: 'edge-fw', cat: 'Threat Intel' },
  { sev: 'High', rule: 'Suspicious PowerShell download cradle', agent: 'hr-lt-14', cat: 'Intrusion' },
  { sev: 'Low', rule: 'Password policy not enforced', agent: 'dc-01', cat: 'Policy Violation' },
  { sev: 'Medium', rule: 'Phishing link clicked from payroll mailbox', agent: 'mail-gw', cat: 'Phishing' },
  { sev: 'Critical', rule: 'Outbound transfer to unknown host, 2.1 GB', agent: 'db-03', cat: 'Data Leak' },
]

function ConsolePreview() {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) return undefined
    const t = setInterval(() => setOffset((o) => (o + 1) % FEED.length), 2600)
    return () => clearInterval(t)
  }, [])
  const rows = Array.from({ length: 5 }, (_, i) => ({ ...FEED[(offset + i) % FEED.length], key: (offset + i) % FEED.length, i }))

  return (
    <div className="relative">
      <div aria-hidden className="absolute -inset-6 rounded-[28px] bg-gradient-to-tr from-[#3b8ef0]/25 via-transparent to-[#3dd68c]/15 blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-line-strong/70 bg-panel/90 shadow-pop backdrop-blur">
        {/* window bar */}
        <div className="flex items-center gap-2 border-b border-line bg-tile/60 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sev-critical/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-sev-medium/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-sev-low/80" />
          <span className="ml-3 truncate font-mono text-[11.5px] text-ink-faint">sira-console / incident-management</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted">
            <LiveDot /> Live
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_150px]">
          {/* tiles */}
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            {[
              ['Open cases', '12', 'var(--color-brand)'],
              ['Critical', '2', SEV.Critical],
              ['Resolved today', '9', SEV.Low],
            ].map(([label, value, color]) => (
              <div key={label} className="rounded-lg border border-line bg-tile/70 p-2.5" style={{ borderLeft: `3px solid ${color}` }}>
                <p className="truncate text-[10.5px] text-ink-faint sm:text-[11px]">{label}</p>
                <p className="mt-0.5 text-[20px] font-semibold tabular">{value}</p>
              </div>
            ))}
          </div>

          {/* feed */}
          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-2 text-[11.5px] font-medium text-ink-muted">
              <HiOutlineBellAlert aria-hidden className="text-brand" /> Incoming alerts
            </p>
            <ul className="space-y-1.5" aria-label="Example alert feed">
              {rows.map((r) => (
                <li
                  key={`${r.key}-${offset}`}
                  className={cn('flex items-center gap-2.5 rounded-md border border-line bg-base/60 px-2.5 py-2', r.i === 0 && 'animate-fade-in border-brand/40')}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SEV[r.sev] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-ink">{r.rule}</span>
                    <span className="block truncate font-mono text-[10.5px] text-ink-faint">
                      {r.agent} · {r.cat}
                    </span>
                  </span>
                  <span className="hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold sm:inline" style={{ color: SEV[r.sev], background: `color-mix(in srgb, ${SEV[r.sev]} 14%, transparent)` }}>
                    {r.sev}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* radar */}
          <div className="hidden flex-col items-center justify-center gap-2 sm:flex">
            <div className="relative h-[130px] w-[130px]">
              {[1, 0.68, 0.36].map((s) => (
                <div key={s} className="absolute inset-0 m-auto rounded-full border border-brand/25" style={{ width: `${s * 100}%`, height: `${s * 100}%` }} />
              ))}
              <div className="absolute inset-0 rounded-full animate-sweep" style={{ background: 'conic-gradient(from 0deg, transparent 0deg, transparent 290deg, rgb(59 142 240 / 0.45) 360deg)' }} />
              <span className="absolute left-[28%] top-[30%] h-1.5 w-1.5 rounded-full bg-sev-critical shadow-[0_0_10px_var(--color-sev-critical)]" />
              <span className="absolute left-[66%] top-[58%] h-1.5 w-1.5 rounded-full bg-sev-high shadow-[0_0_10px_var(--color-sev-high)]" />
              <span className="absolute left-[44%] top-[72%] h-1.5 w-1.5 rounded-full bg-sev-low shadow-[0_0_10px_var(--color-sev-low)]" />
            </div>
            <p className="font-mono text-[10.5px] text-ink-faint">Scanning 214 agents</p>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11.5px] text-ink-faint">Illustrative preview of the SIRA console. Alerts shown are examples.</p>
    </div>
  )
}

function Hero({ consoleHref, consoleLabel }) {
  return (
    <section id="top" className="relative pt-28 sm:pt-36">
      <Backdrop />
      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-4 pb-20 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pb-28">
        <div>
          <Reveal>
            <Eyebrow>
              <LiveDot color="var(--color-brand)" /> 24/7 Security Operations Centre
            </Eyebrow>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-6 text-[38px] font-semibold leading-[1.08] tracking-tight sm:text-[54px] lg:text-[60px]">
              See every threat.
              <br />
              <GradientText>Stop it before it spreads.</GradientText>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-ink-muted sm:text-[17.5px]">
              SIRA watches your servers, endpoints and network around the clock. Every alert is checked against threat intelligence, grouped into a clear case, and
              closed with a report your management can read in a minute.
            </p>
          </Reveal>
          <Reveal delay={240} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="#contact" className="btn btn-primary h-12 px-6 text-[14.5px] shadow-[0_10px_30px_-10px_rgb(59_142_240/0.8)]">
              Book a security assessment
              <HiArrowRight aria-hidden />
            </a>
            <Link to={consoleHref} className="btn btn-secondary h-12 px-6 text-[14.5px]">
              <HiOutlineLockClosed aria-hidden />
              {consoleLabel}
            </Link>
          </Reveal>
          <Reveal delay={320} as="ul" className="mt-10 grid max-w-lg grid-cols-1 gap-3 text-[13.5px] text-ink-muted sm:grid-cols-3">
            {['Round-the-clock monitoring', 'Intel-enriched alerts', 'Client-ready reports'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sev-low/15 text-sev-low">
                  <HiCheck aria-hidden className="text-[12px]" />
                </span>
                {t}
              </li>
            ))}
          </Reveal>
        </div>
        <Reveal delay={200}>
          <ConsolePreview />
        </Reveal>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Trust strip                                                         */
/* ------------------------------------------------------------------ */

const COVERAGE = [
  [HiOutlineServerStack, 'Windows and Linux servers'],
  [HiOutlineCpuChip, 'Endpoints and laptops'],
  [HiOutlineCloudArrowUp, 'Cloud workloads'],
  [HiOutlineGlobeAlt, 'Firewalls and edge'],
  [HiOutlineEnvelope, 'Mail gateways'],
  [HiOutlineFingerPrint, 'Identity and access'],
]

function CoverageStrip() {
  return (
    <section aria-label="What we monitor" className="border-y border-line bg-panel/50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <p className="text-center font-mono text-[11.5px] uppercase tracking-[0.16em] text-ink-faint">What we keep an eye on</p>
        <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
          {COVERAGE.map(([Icon, label]) => (
            <li key={label} className="flex items-center justify-center gap-2 text-[13px] text-ink-muted">
              <Icon aria-hidden className="shrink-0 text-[18px] text-brand" />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Services                                                            */
/* ------------------------------------------------------------------ */

const SERVICES = [
  {
    icon: HiOutlineEye,
    color: '#3b8ef0',
    title: 'Managed SOC monitoring',
    text: 'Security agents on your servers and endpoints stream events to our SOC. Analysts watch them 24 hours a day, 7 days a week.',
    points: ['Wazuh-based detection', 'Severity triage in minutes', 'Noise grouped, not ignored'],
  },
  {
    icon: HiOutlineShieldExclamation,
    color: '#e5484d',
    title: 'Incident response',
    text: 'When an investigation turns out to be real, it becomes an incident with an owner, a timeline and clear next steps.',
    points: ['Containment guidance', 'Root-cause analysis', 'Remediation tracking'],
  },
  {
    icon: HiOutlineMagnifyingGlass,
    color: '#3dd68c',
    title: 'Threat intelligence',
    text: 'Every IP, domain and file hash is checked against global intelligence feeds, so a known attacker is flagged on first sight.',
    points: ['VirusTotal lookups', 'AbuseIPDB reputation', 'On-demand indicator checks'],
  },
  {
    icon: HiOutlineClipboardDocumentCheck,
    color: '#f5c451',
    title: 'Vulnerability and compliance',
    text: 'We track weak configurations, missing patches and policy violations before an attacker finds them.',
    points: ['Configuration assessment', 'Policy violation alerts', 'Hardening checklists'],
  },
  {
    icon: HiOutlineDocumentText,
    color: '#a78bfa',
    title: 'Client security reporting',
    text: 'Branded PDF and Word reports with an executive summary, case findings and recommendations, ready to send.',
    points: ['Executive summary', 'Per-case findings', 'PDF, Word and CSV'],
  },
  {
    icon: HiOutlineWrenchScrewdriver,
    color: '#f76b15',
    title: 'Security advisory',
    text: 'Practical advice from the people who watch your alerts every day: access reviews, awareness and roadmap.',
    points: ['Access and role reviews', 'Awareness sessions', 'Quarterly security review'],
  },
]

function Services() {
  return (
    <section id="services" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead
          eyebrow="Services"
          title={
            <>
              Everything a security team does, <GradientText>without building one</GradientText>
            </>
          }
          text="Pick a single service or the full SOC. Either way you get one team, one console and one report."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s, i) => (
            <Reveal key={s.title} delay={(i % 3) * 90}>
              <article className="group relative h-full overflow-hidden rounded-2xl border border-line bg-panel p-6 transition-all duration-300 hover:-translate-y-1 hover:border-line-strong hover:shadow-pop">
                <div
                  aria-hidden
                  className="absolute -right-16 -top-16 h-40 w-40 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100"
                  style={{ background: `${s.color}33` }}
                />
                <span
                  className="relative grid h-12 w-12 place-items-center rounded-xl border"
                  style={{ color: s.color, background: `${s.color}1a`, borderColor: `${s.color}40` }}
                >
                  <s.icon aria-hidden className="text-[24px]" />
                </span>
                <h3 className="relative mt-5 text-[18px] font-semibold">{s.title}</h3>
                <p className="relative mt-2 text-[14px] leading-relaxed text-ink-muted">{s.text}</p>
                <ul className="relative mt-5 space-y-2 border-t border-line pt-4">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-center gap-2 text-[13px] text-ink-muted">
                      <HiCheck aria-hidden className="shrink-0" style={{ color: s.color }} />
                      {p}
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* How it works                                                        */
/* ------------------------------------------------------------------ */

const STEPS = [
  { n: '01', title: 'Discover and scope', text: 'A short call to list your assets, risks and who should be told when something happens.', icon: HiOutlineSquares2X2 },
  { n: '02', title: 'Connect your assets', text: 'We install lightweight agents and connect them to SIRA over a secured webhook. Nothing changes for your users.', icon: HiOutlineBolt },
  { n: '03', title: 'Monitor and triage', text: 'Alerts are classified, grouped and enriched with threat intel. Analysts open a case for anything that matters.', icon: HiOutlineEye },
  { n: '04', title: 'Respond and report', text: 'Incidents are contained and closed. You receive a clear report with findings and what to do next.', icon: HiOutlineChartBarSquare },
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="relative scroll-mt-20 border-y border-line bg-panel/40 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead eyebrow="How it works" title="From first call to first report in four steps" text="Onboarding is planned around your team, not ours. Most of the work happens on our side." />
        <div className="relative mt-16">
        <div aria-hidden className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-brand/50 to-transparent lg:block" />
        <ol className="relative grid gap-8 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} as="li" delay={i * 110} className="relative">
              <div className="flex items-center gap-4 lg:flex-col lg:items-start">
                <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-brand/40 bg-base text-brand shadow-[0_0_0_6px_var(--color-base)]">
                  <s.icon aria-hidden className="text-[24px]" />
                </span>
                <span className="font-mono text-[13px] text-ink-faint lg:mt-2">STEP {s.n}</span>
              </div>
              <h3 className="mt-4 text-[17px] font-semibold">{s.title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">{s.text}</p>
            </Reveal>
          ))}
        </ol>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Instructions: console role by role                                  */
/* ------------------------------------------------------------------ */

const GUIDES = [
  {
    id: 'analyst',
    label: 'SOC analyst',
    icon: HiOutlineMagnifyingGlass,
    intro: 'Your day starts in Incident management.',
    steps: [
      ['Sign in', 'Use the account your SOC lead created. You land on your own dashboard.'],
      ['Work the alert queue', 'Open Incident management > Alerts. Filter by severity, agent or date and open any alert for the full detail.'],
      ['Open a case', 'Tick one or more related alerts and choose Create case. They are grouped into one investigation.'],
      ['Investigate and enrich', 'On the case, run threat intel enrichment, write your analysis and the remediation.'],
      ['Escalate or resolve', 'Move a confirmed threat to an incident, or resolve the case with a short note.'],
    ],
  },
  {
    id: 'lead',
    label: 'SOC lead',
    icon: HiOutlineUserGroup,
    intro: 'You keep the queue moving and the client informed.',
    steps: [
      ['Watch the dashboard', 'Open cases, severity mix and response times at a glance.'],
      ['Assign the work', 'Assign cases to analysts, or change the status of many cases at once.'],
      ['Manage the team', 'Add users under Users and reset their access when needed.'],
      ['Generate a client report', 'On Cases, tick the cases to include and press Generate report. Edit the text and download PDF or Word.'],
    ],
  },
  {
    id: 'employee',
    label: 'Employee',
    icon: HiOutlineBellAlert,
    intro: 'Seen something odd? Tell the SOC in under a minute.',
    steps: [
      ['Sign in', 'Use the account your company gave you.'],
      ['Report an issue', 'Open Cases and press Report an issue. Describe what you saw, where and when.'],
      ['Follow your case', 'You see only your own cases and get notified when the SOC updates them.'],
    ],
  },
  {
    id: 'admin',
    label: 'Super admin',
    icon: HiOutlineKey,
    intro: 'You decide who can do what.',
    steps: [
      ['Set role permissions', 'Open Roles and permissions and switch any feature on or off for each role. The server enforces it.'],
      ['Review the audit log', 'Every sign-in, change and export is recorded under Audit logs.'],
      ['Check integrations', 'Make sure the Wazuh and threat intel feeds are healthy under Integrations.'],
    ],
  },
]

function GetStarted({ consoleHref, consoleLabel }) {
  const [tab, setTab] = useState(GUIDES[0].id)
  const guide = GUIDES.find((g) => g.id === tab)

  return (
    <section id="get-started" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead
          eyebrow="Instructions"
          title="Using the SIRA console"
          text="Each role sees only what it needs. Choose your role to see how to get started."
        />
        <Reveal className="mt-12">
          <div role="tablist" aria-label="Choose your role" className="mx-auto grid max-w-3xl grid-cols-2 gap-1.5 rounded-xl border border-line bg-panel p-1.5 sm:flex">
            {GUIDES.map((g) => {
              const active = g.id === tab
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  id={`tab-${g.id}`}
                  aria-selected={active}
                  aria-controls={`panel-${g.id}`}
                  onClick={() => setTab(g.id)}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[13px] font-medium transition-colors sm:px-3 sm:text-[13.5px]',
                    active ? 'bg-brand text-white shadow' : 'text-ink-muted hover:bg-tile hover:text-ink'
                  )}
                >
                  <g.icon aria-hidden className="text-[17px]" />
                  {g.label}
                </button>
              )
            })}
          </div>
        </Reveal>

        <div
          key={guide.id}
          role="tabpanel"
          id={`panel-${guide.id}`}
          aria-labelledby={`tab-${guide.id}`}
          className="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-6 animate-fade-in lg:grid-cols-[280px_minmax(0,1fr)]"
        >
          <div className="rounded-2xl border border-line bg-gradient-to-b from-brand-soft to-panel p-6">
            <guide.icon aria-hidden className="text-[30px] text-brand" />
            <h3 className="mt-4 text-[20px] font-semibold">{guide.label}</h3>
            <p className="mt-2 text-[14px] text-ink-muted">{guide.intro}</p>
            <Link to={consoleHref} className="btn btn-primary mt-6 w-full">
              {consoleLabel}
              <HiArrowRight aria-hidden />
            </Link>
          </div>
          <ol className="space-y-3">
            {guide.steps.map(([title, text], i) => (
              <li key={title} className="flex gap-4 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-line-strong">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-tile font-mono text-[13px] font-medium text-brand">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-medium">{title}</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Case study                                                          */
/* ------------------------------------------------------------------ */

const PIPELINE = [
  { icon: HiOutlineServerStack, title: 'Wazuh agents', text: 'Events from servers and endpoints' },
  { icon: HiOutlineLockClosed, title: 'Secured webhook', text: 'Shared-secret check on every call' },
  { icon: HiOutlineRectangleStack, title: 'Classify and group', text: '9 categories, duplicates merged' },
  { icon: HiOutlineGlobeAlt, title: 'Threat intel', text: 'VirusTotal and AbuseIPDB' },
  { icon: HiOutlineShieldCheck, title: 'Cases and incidents', text: 'Owner, status, analysis, audit' },
  { icon: HiOutlineDocumentText, title: 'Client report', text: 'PDF, Word or CSV in one click' },
]

const FACTS = [
  ['9', 'alert categories detected automatically', 'var(--color-brand)'],
  ['17', 'feature permissions across 4 roles', SEV.Low],
  ['3', 'report formats: PDF, Word and CSV', SEV.Medium],
  ['195', 'automated backend checks passing', SEV.High],
]

const STACK = ['React 18', 'Vite', 'Tailwind CSS 4', 'Node.js', 'Express 5', 'MongoDB', 'Wazuh', 'VirusTotal', 'AbuseIPDB', 'Server-sent events', 'pdf-lib', 'docx']

function CaseStudy() {
  return (
    <section id="case-study" className="relative scroll-mt-20 overflow-hidden border-y border-line bg-panel/40 py-20 sm:py-28">
      <div aria-hidden className="absolute left-[-200px] top-20 h-[400px] w-[400px] rounded-full bg-[#3b8ef0]/10 blur-[120px]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead
          eyebrow="Case study"
          title={
            <>
              Building SIRA: <GradientText>from raw alert to client report</GradientText>
            </>
          }
          text="How we built our own SOC console so analysts spend their time on threats, not on spreadsheets."
        />

        {/* challenge / solution */}
        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          <Reveal>
            <article className="h-full rounded-2xl border border-line bg-panel p-6 sm:p-8">
              <span className="inline-flex items-center gap-2 rounded-full bg-sev-critical/12 px-3 py-1 text-[12px] font-medium text-sev-critical">
                <HiOutlineShieldExclamation aria-hidden /> The challenge
              </span>
              <ul className="mt-5 space-y-3 text-[14.5px] leading-relaxed text-ink-muted">
                {[
                  'Thousands of raw Wazuh alerts a day, most of them repeats of the same event.',
                  'Analysts checked suspicious IPs by hand on several websites.',
                  'Cases lived in chats and spreadsheets, with no owner and no history.',
                  'Every client report was written from scratch in a word processor.',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sev-critical" />
                    {t}
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
          <Reveal delay={100}>
            <article className="h-full rounded-2xl border border-line bg-panel p-6 sm:p-8">
              <span className="inline-flex items-center gap-2 rounded-full bg-sev-low/12 px-3 py-1 text-[12px] font-medium text-sev-low">
                <HiOutlineShieldCheck aria-hidden /> What we built
              </span>
              <ul className="mt-5 space-y-3 text-[14.5px] leading-relaxed text-ink-muted">
                {[
                  'Alerts are classified and grouped as they arrive, so one attack is one case.',
                  'Every IP and indicator is enriched with VirusTotal and AbuseIPDB automatically.',
                  'Investigations and incidents with owners, statuses, live notifications and a full audit log.',
                  'A report builder that fills itself from the cases and exports a branded PDF or Word file.',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <HiCheck aria-hidden className="mt-1 shrink-0 text-sev-low" />
                    {t}
                  </li>
                ))}
              </ul>
            </article>
          </Reveal>
        </div>

        {/* pipeline */}
        <Reveal className="mt-14">
          <h3 className="text-center text-[13px] font-medium uppercase tracking-[0.14em] text-ink-faint">How an alert flows through SIRA</h3>
          <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:gap-0">
            {PIPELINE.map((p, i) => (
              <li key={p.title} className="relative flex items-center gap-3 rounded-xl border border-line bg-base/70 p-4 lg:mx-1.5 lg:flex-col lg:items-start">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                  <p.icon aria-hidden className="text-[20px]" />
                </span>
                <span className="min-w-0">
                  <span className="block font-mono text-[10.5px] text-ink-faint">0{i + 1}</span>
                  <span className="block text-[14px] font-medium">{p.title}</span>
                  <span className="block text-[12.5px] text-ink-muted">{p.text}</span>
                </span>
                {i < PIPELINE.length - 1 && (
                  <HiArrowRight aria-hidden className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-base text-[18px] text-brand lg:block" />
                )}
              </li>
            ))}
          </ol>
        </Reveal>

        {/* facts */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([value, label, color], i) => (
            <Reveal key={label} delay={i * 80}>
              <div className="relative h-full overflow-hidden rounded-2xl border border-line bg-panel p-6">
                <div aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
                <p className="text-[42px] font-semibold leading-none tabular" style={{ color }}>
                  {value}
                </p>
                <p className="mt-3 text-[13.5px] text-ink-muted">{label}</p>
              </div>
            </Reveal>
          ))}
        </div>

        {/* stack */}
        <Reveal className="mt-12 text-center">
          <p className="text-[13px] text-ink-faint">Built with</p>
          <ul className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
            {STACK.map((s) => (
              <li key={s} className="rounded-full border border-line bg-base/70 px-3 py-1.5 font-mono text-[12px] text-ink-muted">
                {s}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* CTA + footer                                                        */
/* ------------------------------------------------------------------ */

function Contact({ consoleHref, consoleLabel }) {
  return (
    <section id="contact" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-brand/30 bg-gradient-to-br from-[#16253d] via-panel to-[#12261d] p-8 text-center sm:p-14">
            <div aria-hidden className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 opacity-60">
              {[1, 0.7, 0.4].map((s) => (
                <div key={s} className="absolute inset-0 m-auto rounded-full border border-brand/15" style={{ width: `${s * 100}%`, height: `${s * 100}%` }} />
              ))}
              <div className="absolute inset-0 rounded-full animate-sweep" style={{ background: 'conic-gradient(from 0deg, transparent 0deg, transparent 300deg, rgb(59 142 240 / 0.2) 360deg)' }} />
            </div>
            <div className="relative">
              <h2 className="mx-auto max-w-2xl text-[28px] font-semibold leading-tight tracking-tight text-white sm:text-[40px]">
                Ready to see your network the way an attacker does?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[15.5px] text-[#c4cbd8]">
                Book a free security assessment. We will review your setup and tell you honestly where the gaps are.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Security assessment request')}`}
                  className="btn btn-primary h-12 px-6 text-[14.5px] shadow-[0_10px_30px_-10px_rgb(59_142_240/0.9)]"
                >
                  <HiOutlineEnvelope aria-hidden />
                  Email the SOC team
                </a>
                <Link to={consoleHref} className="btn h-12 border border-white/15 bg-white/5 px-6 text-[14.5px] text-white hover:bg-white/10">
                  {consoleLabel}
                  <HiArrowRight aria-hidden />
                </Link>
              </div>
              <p className="mt-5 font-mono text-[12.5px] text-[#8f98a9]">{CONTACT_EMAIL}</p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo className="text-[17px]" />
          <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-ink-muted">
            SIRA Security Operations: 24/7 monitoring, incident response and threat intelligence for growing businesses.
          </p>
        </div>
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink-faint">Explore</p>
          <ul className="mt-4 space-y-2.5">
            {NAV.map(([label, href]) => (
              <li key={href}>
                <a href={href} className="text-[13.5px] text-ink-muted hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink-faint">Console</p>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link to="/login" className="text-[13.5px] text-ink-muted hover:text-ink">
                Sign in
              </Link>
            </li>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-[13.5px] text-ink-muted hover:text-ink">
                Contact
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-[12.5px] text-ink-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {year} SIRA Security Operations. All rights reserved.</p>
          <p className="inline-flex items-center gap-2">
            <LiveDot /> SOC monitoring active
          </p>
        </div>
      </div>
    </footer>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Landing() {
  const { user, isAuthenticated } = useAuth()
  const consoleHref = isAuthenticated ? defaultRouteFor(user.role) : '/login'
  const consoleLabel = isAuthenticated ? 'Open the console' : 'Sign in to the console'

  useEffect(() => {
    document.title = 'SIRA | 24/7 Security Operations Centre'
    const html = document.documentElement
    const prev = html.style.scrollBehavior
    html.style.scrollBehavior = 'smooth'
    return () => {
      html.style.scrollBehavior = prev
      document.title = 'SIRA | Security Operations'
    }
  }, [])

  return (
    <div className="min-h-screen overflow-x-hidden bg-base text-ink">
      <a href="#services" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded focus:bg-panel focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Header consoleHref={consoleHref} consoleLabel={consoleLabel} />
      <main>
        <Hero consoleHref={consoleHref} consoleLabel={consoleLabel} />
        <CoverageStrip />
        <Services />
        <HowItWorks />
        <GetStarted consoleHref={consoleHref} consoleLabel={consoleLabel} />
        <CaseStudy />
        <Contact consoleHref={consoleHref} consoleLabel={consoleLabel} />
      </main>
      <Footer />
    </div>
  )
}
