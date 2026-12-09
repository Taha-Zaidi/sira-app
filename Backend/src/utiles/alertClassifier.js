// Webhook se aane wale alert ko pehchanta hai: Wazuh ka apna detection hai ya Threat-Intel integration ka.
//
// Wazuh ke built-in VirusTotal integration ke alerts: rule.groups mein "virustotal" (rule ids 87100-87105),
// aur data.integration = "virustotal" + data.virustotal{...}. Dusre TI integrations (abuseipdb, misp, otx...)
// ko bhi yahin se pakadte hain. Naya provider jorna ho to PROVIDERS mein ek line add karein.

const PROVIDERS = ["virustotal", "abuseipdb", "misp", "otx", "alienvault", "threatfox", "urlhaus", "shodan", "greynoise"];

const lower = (v) => String(v ?? "").toLowerCase();

export function classifyAlert(alertObj) {
  const groups = (alertObj?.rule?.groups || []).map(lower);
  const integration = lower(alertObj?.data?.integration);
  const data = alertObj?.data || {};

  for (const p of PROVIDERS) {
    if (groups.includes(p) || integration === p || data[p] !== undefined) {
      return { source: "threat_intel", provider: p };
    }
  }
  // Rule IDs 87100-87199 Wazuh ke virustotal rules hain (fallback)
  const id = Number(alertObj?.rule?.id);
  if (id >= 87100 && id <= 87199) return { source: "threat_intel", provider: "virustotal" };

  return { source: "wazuh", provider: null };
}
