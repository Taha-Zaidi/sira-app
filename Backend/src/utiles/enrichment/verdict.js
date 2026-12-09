const THRESHOLDS = Object.freeze({
  abuseMalicious: 75, // AbuseIPDB confidence score >= 75
  abuseSuspicious: 25,
  vtMalicious: 3, // VirusTotal: kam az kam 3 engines "malicious"
  vtSuspicious: 1,
});

/**
 * Dono providers ke natije milakar ek verdict:
 * malicious | suspicious | clean | unknown (koi provider jawab nahi de saka)
 */
export function computeVerdict({ abuseipdb, virustotal }) {
  if (!abuseipdb && !virustotal) return "unknown";

  const abuse = abuseipdb?.score ?? 0;
  const vtMal = virustotal?.malicious ?? 0;
  const vtSus = virustotal?.suspicious ?? 0;

  if (abuse >= THRESHOLDS.abuseMalicious || vtMal >= THRESHOLDS.vtMalicious) return "malicious";
  if (abuse >= THRESHOLDS.abuseSuspicious || vtMal >= THRESHOLDS.vtSuspicious || vtSus >= 2) {
    return "suspicious";
  }
  return "clean";
}

// Activity timeline ke liye chhoti insaani-parhne-wali line
export function summarizeIntel(intel) {
  const parts = [];
  if (intel.abuseipdb) {
    parts.push(
      `AbuseIPDB ${intel.abuseipdb.score}/100 (${intel.abuseipdb.totalReports} reports)`
    );
  }
  if (intel.virustotal) {
    const { malicious, suspicious, totalEngines } = intel.virustotal;
    parts.push(`VirusTotal ${malicious} malicious / ${suspicious} suspicious of ${totalEngines} engines`);
  }
  const geo = intel.abuseipdb?.countryCode || intel.virustotal?.country;
  if (geo) parts.push(geo);
  return parts.join(" · ");
}
