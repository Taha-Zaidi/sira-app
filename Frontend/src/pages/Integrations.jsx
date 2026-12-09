import { HiOutlineSignal, HiOutlineGlobeAlt, HiOutlineShieldExclamation, HiOutlineBellAlert, HiOutlineClipboard } from 'react-icons/hi2'
import { intelApi, statsApi } from '../api/endpoints'
import { API_BASE_URL } from '../api/client'
import { useApi } from '../hooks/useApi'
import { useNotifications } from '../context/NotificationContext'
import { useToast } from '../context/ToastContext'
import { formatNumber } from '../utils/format'
import { Badge, PageHeader, Skeleton } from '../components/ui'

function StatusBadge({ on, onLabel = 'Connected', offLabel = 'Not configured' }) {
  return (
    <Badge tone={on ? 'var(--color-ok)' : 'var(--color-ink-faint)'} dot>
      {on ? onLabel : offLabel}
    </Badge>
  )
}

function Card({ icon: Icon, name, status, description, children }) {
  return (
    <article className="panel flex flex-col p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-tile text-xl text-brand">
            <Icon aria-hidden />
          </span>
          <h2 className="text-[15px] font-semibold">{name}</h2>
        </div>
        {status}
      </div>
      <p className="text-[13px] text-ink-muted">{description}</p>
      {children && <div className="mt-4 border-t border-line pt-4 text-[13px]">{children}</div>}
    </article>
  )
}

export default function Integrations() {
  const overview = useApi((signal) => statsApi.overview(signal), [])
  const intel = useApi((signal) => intelApi.enrichmentStatus(signal), [])
  const { connected } = useNotifications()
  const { addToast } = useToast()
  const webhook = `${API_BASE_URL}/api/webhooks/wazuh`
  const last24 = overview.data?.alerts?.last24h
  const providers = intel.data?.providers || {}

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(webhook)
      addToast('Webhook address copied', 'success')
    } catch {
      addToast('Copy failed. Select the address and copy it manually.', 'error')
    }
  }

  return (
    <>
      <PageHeader title="Integrations" description="The services this console receives alerts from and checks indicators with." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card
          icon={HiOutlineSignal}
          name="Wazuh"
          status={overview.loading ? <Skeleton className="h-5 w-24" /> : <StatusBadge on={last24 > 0} onLabel="Receiving alerts" offLabel="No alerts in 24 hours" />}
          description="Wazuh posts alerts to the webhook below. Alerts at or above the auto-case level open a case automatically."
        >
          <p className="mb-1 text-[12px] text-ink-faint">Webhook address</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-base px-2 py-1.5 font-mono text-[12px]">{webhook}</code>
            <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={copy} aria-label="Copy webhook address">
              <HiOutlineClipboard aria-hidden />
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <dt className="text-[12px] text-ink-faint">Alerts, last 24 hours</dt>
              <dd className="tabular">{formatNumber(last24)}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-ink-faint">Auto-case level</dt>
              <dd className="tabular">{overview.data?.autoTicketLevel ?? '—'} and above</dd>
            </div>
          </dl>
          <p className="mt-3 text-[12px] text-ink-faint">Requests must send the shared secret in the x-wazuh-secret header.</p>
        </Card>

        <Card
          icon={HiOutlineGlobeAlt}
          name="VirusTotal"
          status={intel.loading ? <Skeleton className="h-5 w-24" /> : <StatusBadge on={providers.virustotal} />}
          description="Checks IP addresses, domains, URLs and file hashes. Used for lookups and for source IPs on new cases."
        >
          {!providers.virustotal && !intel.loading && (
            <p className="text-ink-muted">
              Set <code className="font-mono text-ink">VIRUSTOTAL_API_KEY</code> in the backend .env.
            </p>
          )}
          {providers.virustotal && <p className="text-ink-muted">Free API keys allow about 4 lookups a minute; the backend waits between calls.</p>}
        </Card>

        <Card
          icon={HiOutlineShieldExclamation}
          name="AbuseIPDB"
          status={intel.loading ? <Skeleton className="h-5 w-24" /> : <StatusBadge on={providers.abuseipdb} />}
          description="Reputation score for public IP addresses seen in alerts."
        >
          {!providers.abuseipdb && !intel.loading && (
            <p className="text-ink-muted">
              Set <code className="font-mono text-ink">ABUSEIPDB_API_KEY</code> in the backend .env.
            </p>
          )}
          {intel.data && (
            <p className="text-ink-muted">
              Raise severity to High for malicious IPs: <span className="text-ink">{intel.data.autoEscalate ? 'On' : 'Off'}</span>
            </p>
          )}
        </Card>

        <Card
          icon={HiOutlineBellAlert}
          name="Live notifications"
          status={<StatusBadge on={connected} onLabel="Live" offLabel="Reconnecting" />}
          description="Case assignments, updates and new threats are pushed to this browser while you are signed in."
        />
      </div>
    </>
  )
}
