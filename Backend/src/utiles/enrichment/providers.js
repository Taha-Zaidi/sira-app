const TIMEOUT_MS = 8000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const providerError = (code) => Object.assign(new Error(code), { code });

// Free API quotas ka khayal: calls ko line mein lagata hai aur do calls ke beech minimum gap rakhta hai
function createLimiter(minIntervalMs, maxPending = 50) {
  let last = 0;
  let tail = Promise.resolve();
  let pending = 0;

  return function run(fn) {
    if (pending >= maxPending) return Promise.reject(providerError("queue_full"));
    pending += 1;
    const task = tail.then(async () => {
      const wait = Math.max(0, last + minIntervalMs - Date.now());
      if (wait) await sleep(wait);
      last = Date.now();
      return fn();
    });
    tail = task.catch(() => {});
    return task.finally(() => {
      pending -= 1;
    });
  };
}

async function getJson(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 429) throw providerError("rate_limited");
  if (res.status === 401 || res.status === 403) throw providerError("auth_failed");
  if (res.status === 404) throw providerError("not_found");
  if (!res.ok) throw providerError(`http_${res.status}`);
  return res.json();
}

function parseAbuseIpdb(json) {
  const d = json?.data;
  if (!d) throw providerError("bad_response");
  return {
    score: Number(d.abuseConfidenceScore ?? 0),
    totalReports: Number(d.totalReports ?? 0),
    distinctUsers: Number(d.numDistinctUsers ?? 0),
    countryCode: d.countryCode ?? null,
    isp: d.isp ?? null,
    usageType: d.usageType ?? null,
    domain: d.domain ?? null,
    isTor: Boolean(d.isTor),
    lastReportedAt: d.lastReportedAt ? new Date(d.lastReportedAt) : null,
  };
}

function parseVirusTotal(json) {
  const a = json?.data?.attributes;
  if (!a) throw providerError("bad_response");
  const stats = a.last_analysis_stats || {};
  return {
    malicious: Number(stats.malicious ?? 0),
    suspicious: Number(stats.suspicious ?? 0),
    harmless: Number(stats.harmless ?? 0),
    undetected: Number(stats.undetected ?? 0),
    totalEngines: Object.values(stats).reduce((sum, v) => sum + Number(v || 0), 0),
    reputation: Number(a.reputation ?? 0),
    country: a.country ?? null,
    asOwner: a.as_owner ?? null,
    asn: a.asn ?? null,
    lastAnalysisDate: a.last_analysis_date ? new Date(a.last_analysis_date * 1000) : null,
  };
}

// VirusTotal ke har type (ip/domain/url/hash) ka jawab ek hi shakal mein
function parseVirusTotalIndicator(json, type) {
  const base = parseVirusTotal(json);
  const a = json.data.attributes;
  const extra = {};
  if (type === "domain") {
    extra.registrar = a.registrar ?? null;
    extra.categories = a.categories ? [...new Set(Object.values(a.categories))].slice(0, 5) : [];
    extra.creationDate = a.creation_date ? new Date(a.creation_date * 1000) : null;
  } else if (type === "hash") {
    extra.fileName = a.meaningful_name ?? a.names?.[0] ?? null;
    extra.fileType = a.type_description ?? null;
    extra.size = a.size ?? null;
    extra.threatLabel = a.popular_threat_classification?.suggested_threat_label ?? null;
  } else if (type === "url") {
    extra.finalUrl = a.last_final_url ?? null;
    extra.title = a.title ?? null;
  }
  return { ...base, ...extra };
}

const VT_PATH = {
  ip: (v) => `ip_addresses/${encodeURIComponent(v)}`,
  domain: (v) => `domains/${encodeURIComponent(v)}`,
  hash: (v) => `files/${encodeURIComponent(v)}`,
  url: (v) => `urls/${Buffer.from(v).toString("base64url")}`, // VT URL id = base64url, bina padding ke
};

// Limiters process-wide hain (sab requests ek hi quota share karti hain)
let abuseLimiter = null;
let vtLimiter = null;

// Har baar env se padhta hai, taake keys .env se aane ke baad hi dekhi jayen
export function getProviders(env = process.env) {
  abuseLimiter ??= createLimiter(Number(env.ABUSEIPDB_MIN_INTERVAL_MS || 300));
  // VirusTotal free tier: 4 requests/minute => ~15.5 second gap
  vtLimiter ??= createLimiter(Number(env.VIRUSTOTAL_MIN_INTERVAL_MS || 15500));

  const abuseKey = env.ABUSEIPDB_API_KEY?.trim();
  const vtKey = env.VIRUSTOTAL_API_KEY?.trim();

  return {
    abuseipdb: {
      enabled: Boolean(abuseKey),
      check: async (ip) =>
        parseAbuseIpdb(
          await abuseLimiter(() =>
            getJson(
              `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`,
              { Key: abuseKey, Accept: "application/json" }
            )
          )
        ),
    },
    virustotal: {
      enabled: Boolean(vtKey),
      check: async (ip) =>
        parseVirusTotal(
          await vtLimiter(() =>
            getJson(`https://www.virustotal.com/api/v3/ip_addresses/${encodeURIComponent(ip)}`, {
              "x-apikey": vtKey,
              Accept: "application/json",
            })
          )
        ),
    },
  };
}

// Web se TI lookup: koi bhi indicator type VirusTotal par. Wahi limiter use hota hai (free quota bachane ke liye).
export function virusTotalLookup(type, value, env = process.env) {
  const key = env.VIRUSTOTAL_API_KEY?.trim();
  if (!key) return Promise.reject(providerError("not_configured"));
  if (!VT_PATH[type]) return Promise.reject(providerError("unsupported_type"));
  vtLimiter ??= createLimiter(Number(env.VIRUSTOTAL_MIN_INTERVAL_MS || 15500));
  return vtLimiter(() =>
    getJson(`https://www.virustotal.com/api/v3/${VT_PATH[type](value)}`, { "x-apikey": key, Accept: "application/json" })
  ).then((json) => parseVirusTotalIndicator(json, type));
}
