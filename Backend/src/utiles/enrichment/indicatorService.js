import IndicatorIntel from "../../models/indicatorIntel.model.js";
import { detectIndicator, virusTotalGuiUrl } from "./indicator.js";
import { isPrivateIp } from "./ip.js";
import { virusTotalLookup } from "./providers.js";
import { computeVerdict, summarizeIntel } from "./verdict.js";
import { lookupIp, enrichmentStatus } from "./service.js";
import { apiError } from "../apiError.js";

const cacheMs = () => Number(process.env.ENRICHMENT_CACHE_HOURS || 24) * 3600e3;
const FORCE_MIN_AGE_MS = 120e3; // manual refresh se quota na jale

/**
 * Koi bhi indicator (ip/domain/url/hash) ko check karta hai.
 * Wapas: { type, value, verdict, abuseipdb, virustotal, providerErrors, checkedAt, cached, vtLink }
 * Private IP kabhi third-party ko nahi bheja jata -> 400.
 */
export async function lookupIndicator(raw, { force = false } = {}) {
  const ind = detectIndicator(raw);
  if (!ind) {
    throw new apiError(400, "Enter a valid IP address, domain, URL or file hash (MD5 / SHA-1 / SHA-256).");
  }
  if (!enrichmentStatus().enabled) {
    throw new apiError(400, "Threat intelligence is not configured. Set VIRUSTOTAL_API_KEY (and optionally ABUSEIPDB_API_KEY) in the backend .env");
  }

  const vtLink = virusTotalGuiUrl(ind);

  if (ind.type === "ip") {
    if (isPrivateIp(ind.value)) {
      throw new apiError(400, "This is a private/internal IP. It is never sent to external services, so there is nothing to look up.");
    }
    const r = await lookupIp(ind.value, { force });
    return { ...ind, verdict: r.verdict, abuseipdb: r.abuseipdb, virustotal: r.virustotal, providerErrors: r.providerErrors || {}, checkedAt: r.checkedAt, cached: Boolean(r.cached), vtLink };
  }

  // domain / url / hash: sirf VirusTotal
  if (!enrichmentStatus().providers.virustotal) {
    throw new apiError(400, "VirusTotal is not configured. Set VIRUSTOTAL_API_KEY in the backend .env (domains, URLs and file hashes are checked on VirusTotal only).");
  }

  const cached = await IndicatorIntel.findOne({ type: ind.type, value: ind.value }).lean();
  if (cached) {
    const age = Date.now() - new Date(cached.checkedAt).getTime();
    const hadError = Object.values(cached.providerErrors || {}).some(Boolean);
    const fresh = force ? age < FORCE_MIN_AGE_MS : age < (hadError ? 10 * 60e3 : cacheMs());
    if (fresh) return { ...ind, ...cached, abuseipdb: null, cached: true, vtLink };
  }

  let virustotal = cached?.virustotal ?? null;
  let err = null;
  try {
    virustotal = await virusTotalLookup(ind.type, ind.value);
  } catch (e) {
    // not_found = VT ne is cheez ko kabhi dekha hi nahi: yeh "error" nahi, ek jawab hai
    err = e.code || e.message || "error";
  }

  if (err === "not_found" && !virustotal) {
    const doc = { ...ind, verdict: "unknown", virustotal: null, providerErrors: { virustotal: "not_found" }, checkedAt: new Date() };
    await IndicatorIntel.updateOne({ type: ind.type, value: ind.value }, { $set: doc }, { upsert: true });
    return { ...doc, abuseipdb: null, cached: false, vtLink };
  }
  if (err && !virustotal) {
    throw new apiError(err === "rate_limited" ? 429 : 502, `VirusTotal lookup failed: ${err}`);
  }

  const doc = {
    ...ind,
    verdict: computeVerdict({ abuseipdb: null, virustotal }),
    virustotal,
    providerErrors: { virustotal: err },
    checkedAt: new Date(),
  };
  await IndicatorIntel.updateOne({ type: ind.type, value: ind.value }, { $set: doc }, { upsert: true });
  return { ...doc, abuseipdb: null, cached: false, vtLink };
}

export const describeIntel = (r) => summarizeIntel(r) || (r.verdict === "unknown" ? "Not found on VirusTotal" : "");
