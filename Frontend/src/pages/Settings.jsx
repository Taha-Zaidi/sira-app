import { HiOutlineArrowPath, HiOutlineMoon, HiOutlineSun } from 'react-icons/hi2'
import {
  ALERT_COUNT_OPTIONS,
  ALERT_ORDER_OPTIONS,
  THEME_OPTIONS,
  usePreferences,
} from '../context/PreferencesContext'
import { cn } from '../utils/cn'
import { Button, PageHeader, Panel, Tabs } from '../components/ui'

const THEME_ICONS = { dark: HiOutlineMoon, light: HiOutlineSun }

// Har setting ek row: naam + wazahat, control daayen taraf. Badalte hi lag jati hai (Save nahi).
function Row({ title, description, children }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 max-w-md">
        <p className="text-[13.5px] font-medium">{title}</p>
        <p className="mt-0.5 text-[12.5px] text-ink-muted">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function ThemePicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-2 sm:w-72">
      {THEME_OPTIONS.map((o) => {
        const Icon = THEME_ICONS[o.value]
        const selected = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] font-medium transition-colors',
              selected ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-tile text-ink-muted hover:border-line-strong hover:text-ink'
            )}
          >
            <Icon aria-hidden className="text-lg" /> {o.label}
          </button>
        )
      })}
    </div>
  )
}

export default function Settings() {
  const { theme, alertsPerPage, alertOrder, setPreference, reset } = usePreferences()

  return (
    <>
      <PageHeader
        title="Settings"
        description="How this app looks and how alerts are listed. Saved in this browser and applied right away."
        actions={
          <Button variant="secondary" icon={HiOutlineArrowPath} onClick={reset}>
            Reset to defaults
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Appearance" bodyClassName="p-5">
          <Row title="Theme" description="Dark is easier on the eyes in a dim SOC room. Light suits a bright office.">
            <ThemePicker value={theme} onChange={(v) => setPreference('theme', v)} />
          </Row>
        </Panel>

        <Panel title="Alerts" bodyClassName="divide-y divide-line p-5">
          <Row title="Alerts to show" description="How many alerts are listed on one page of Incident management.">
            <Tabs
              size="sm"
              label="Alerts per page"
              items={ALERT_COUNT_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
              value={alertsPerPage}
              onChange={(v) => setPreference('alertsPerPage', v)}
            />
          </Row>
          <Row title="Alert order" description="Recent first puts the newest alerts on top. Oldest first starts from the earliest.">
            <Tabs
              size="sm"
              label="Alert order"
              items={ALERT_ORDER_OPTIONS}
              value={alertOrder}
              onChange={(v) => setPreference('alertOrder', v)}
            />
          </Row>
        </Panel>
      </div>
    </>
  )
}
