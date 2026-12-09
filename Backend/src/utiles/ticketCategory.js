// Wazuh alert -> ticket category (Incident Management ke "Category" filter / dashboard breakdown ke liye).
// Sirf andaza hai: analyst ticket khol kar category badal sakta hai.

const RULES = [
  ["Malware", /malware|virus|trojan|rootkit|ransom|yara|clamav|virustotal_malicious/],
  ["Phishing", /phish|spoof|suspicious[_ ]?mail|office365.*mail/],
  ["Brute Force", /brute|multiple.*(fail|attempt)|authentication_failures|password spray/],
  ["Vulnerability", /vulnerab|cve-\d|vulnerability-detector/],
  ["Data Leak", /exfil|data[_ ]?leak|dlp/],
  ["Policy Violation", /policy|compliance|\bsca\b|pci_dss|gdpr|hipaa|\bcis\b/],
  ["Intrusion", /attack|exploit|intrusion|ids|sql injection|xss|web|scan|recon|privilege|sudo|authentication_failed|invalid_login/],
];

export function categoryFromAlert({ source, rawAlert, ruleDescription } = {}) {
  if (source === "threat_intel") return "Threat Intel";
  const groups = Array.isArray(rawAlert?.rule?.groups) ? rawAlert.rule.groups.join(" ") : "";
  const text = `${groups} ${ruleDescription || rawAlert?.rule?.description || ""}`.toLowerCase();
  for (const [category, rx] of RULES) {
    if (rx.test(text)) return category;
  }
  return "Other";
}
