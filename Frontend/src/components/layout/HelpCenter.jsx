import { Modal, SeverityDot } from '../ui'
import { SEVERITIES } from '../../constant/options'

const LEVELS = { Critical: 'Rule level 12 and above', High: 'Rule level 9 to 11', Medium: 'Rule level 6 to 8', Low: 'Rule level 5 and below' }

export function HelpCenter({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="Help center" description="How work moves through the console.">
      <div className="space-y-6 text-[13.5px] text-ink-muted">
        <section>
          <h3 className="mb-2 font-semibold text-ink">From alert to incident</h3>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Wazuh sends alerts. Repeated alerts for the same rule on the same agent are grouped into one case.</li>
            <li>Every case starts as an investigation. Assign it, add notes and record your analysis.</li>
            <li>When the threat is confirmed, escalate the investigation to an incident.</li>
            <li>Record the remediation, then resolve or close the case.</li>
          </ol>
        </section>
        <section>
          <h3 className="mb-2 font-semibold text-ink">Severity</h3>
          <ul className="space-y-1.5">
            {SEVERITIES.map((s) => (
              <li key={s} className="flex items-center gap-2">
                <SeverityDot value={s} />
                <span className="w-16 text-ink">{s}</span>
                {LEVELS[s]}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-2 font-semibold text-ink">Threat intelligence</h3>
          <p>
            Look up an IP address, domain, URL or file hash on the Threat intelligence page. Private IP addresses are never sent to
            outside services.
          </p>
        </section>
      </div>
    </Modal>
  )
}
