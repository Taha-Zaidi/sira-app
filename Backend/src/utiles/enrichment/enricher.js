import { normalizeIp, isPrivateIp } from "./ip.js";
import { computeVerdict } from "./verdict.js";

/**
 * IP enrichment ka dimagh (DB/HTTP se alag, taake test ho sake).
 *   store:        { find(ip) -> doc|null, save(doc) }
 *   getProviders: () -> { name: { enabled, check(ip) } }
 */
export function createEnricher({
  store,
  getProviders,
  now = () => Date.now(),
  cacheHours = 24,
  retryMinutes = 10, // provider error (jaise rate limit) ke baad itni der baad dobara koshish
  forceMinAgeSeconds = 120, // manual re-check se quota na jale: 2 minute se taaza data dobara nahi mangte
}) {
  const inflight = new Map(); // ek hi IP par ek waqt mein ek hi lookup

  // purane cache documents mein yehi cheez "errors" naam se thi; unhe bhi samajh lo
  const errorsOf = (doc) => doc?.providerErrors ?? doc?.errors ?? {};

  const isFresh = (cached, enabledNames) => {
    const age = now() - new Date(cached.checkedAt).getTime();
    const hadError = enabledNames.some((n) => errorsOf(cached)[n]);
    // naya provider enable hua jiska data cache mein nahi
    const missing = enabledNames.some((n) => !cached[n] && !errorsOf(cached)[n]);
    if (missing) return false;
    return age < (hadError ? retryMinutes * 60e3 : cacheHours * 3600e3);
  };

  async function lookup(ip, { force }) {
    const providers = getProviders();
    const enabled = Object.entries(providers).filter(([, p]) => p.enabled);

    if (enabled.length === 0) {
      return { ip, verdict: "unknown", disabled: true, abuseipdb: null, virustotal: null, providerErrors: {}, checkedAt: null };
    }

    const enabledNames = enabled.map(([n]) => n);
    const cached = await store.find(ip);

    if (cached) {
      const ageSec = (now() - new Date(cached.checkedAt).getTime()) / 1000;
      if (force ? ageSec < forceMinAgeSeconds : isFresh(cached, enabledNames)) {
        return { ...cached, cached: true };
      }
    }

    const settled = await Promise.all(
      enabled.map(async ([name, p]) => {
        try {
          return [name, await p.check(ip), null];
        } catch (err) {
          return [name, null, err.code || err.message || "error"];
        }
      })
    );

    const doc = {
      ip,
      abuseipdb: cached?.abuseipdb ?? null,
      virustotal: cached?.virustotal ?? null,
      providerErrors: {},
      checkedAt: new Date(now()),
    };
    for (const [name, data, err] of settled) {
      if (data) doc[name] = data; // naya data
      doc.providerErrors[name] = err; // (provider fail ho to purana achha data bacha rehta hai)
    }
    doc.verdict = computeVerdict(doc);

    await store.save(doc);
    return { ...doc, cached: false };
  }

  async function enrichIp(rawIp, { force = false } = {}) {
    const ip = normalizeIp(rawIp);
    if (!ip) return null;

    if (isPrivateIp(ip)) {
      return { ip, verdict: "private", abuseipdb: null, virustotal: null, providerErrors: {}, checkedAt: null };
    }

    const key = `${ip}|${force}`;
    if (inflight.has(key)) return inflight.get(key);

    const promise = lookup(ip, { force }).finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }

  return { enrichIp };
}
