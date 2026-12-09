import { normalizeIp } from "./ip.js";

const HASH_RE = /^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i; // md5 | sha1 | sha256
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

// "hxxp://evil[.]com" jaisi defanged shakal ko asli shakal mein badalta hai
const refang = (v) =>
  v.replace(/^hxxp/i, "http").replace(/\[\.\]|\(\.\)/g, ".").replace(/\[:\]/g, ":");

/**
 * Jo bhi user ne likha usay pehchano: ip | hash | url | domain.
 * Wapas { type, value } (value normalized) ya null agar kuch bhi match na ho.
 */
export function detectIndicator(raw) {
  if (typeof raw !== "string") return null;
  const input = refang(raw.trim());
  if (!input || input.length > 2048) return null;

  const ip = normalizeIp(input);
  if (ip) return { type: "ip", value: ip };

  if (HASH_RE.test(input)) return { type: "hash", value: input.toLowerCase() };

  if (/^https?:\/\//i.test(input)) {
    try {
      const u = new URL(input);
      return { type: "url", value: u.toString() };
    } catch {
      return null;
    }
  }

  const host = input.toLowerCase().replace(/\.$/, "");
  if (DOMAIN_RE.test(host)) return { type: "domain", value: host };

  return null;
}

// VirusTotal web page ka link (analyst ke liye "VirusTotal par dekhein")
export function virusTotalGuiUrl({ type, value }) {
  const base = "https://www.virustotal.com/gui";
  switch (type) {
    case "ip": return `${base}/ip-address/${encodeURIComponent(value)}`;
    case "domain": return `${base}/domain/${encodeURIComponent(value)}`;
    case "hash": return `${base}/file/${encodeURIComponent(value)}`;
    case "url": return `${base}/url/${Buffer.from(value).toString("base64url")}`;
    default: return null;
  }
}
