import net from "node:net";

// Valid IP ho to normalized string, warna null. IPv4-mapped IPv6 (::ffff:1.2.3.4) -> IPv4
export function normalizeIp(value) {
  if (typeof value !== "string") return null;
  let ip = value.trim();
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped) ip = mapped[1];
  return net.isIP(ip) ? ip.toLowerCase() : null;
}

const inV4 = (n, bits, base) => {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return ((n & mask) >>> 0) === ((base & mask) >>> 0);
};

const v4ToInt = (ip) => ip.split(".").reduce((acc, o) => ((acc << 8) | Number(o)) >>> 0, 0);

// [CIDR base, prefix]: private, loopback, link-local, CGNAT, docs/test, multicast, reserved
const V4_NON_PUBLIC = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
].map(([base, bits]) => ({ base: v4ToInt(base), bits }));

/**
 * true => internal/non-routable IP. Aise IPs KABHI kisi third-party service ko nahi bheje jate
 * (privacy) aur unka reputation check bemani hai.
 */
export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const n = v4ToInt(ip);
    return V4_NON_PUBLIC.some(({ base, bits }) => inV4(n, bits, base));
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    return (
      v === "::" || v === "::1" ||
      /^fe[89ab]/.test(v) || // fe80::/10 link-local
      /^f[cd]/.test(v) || // fc00::/7 unique local
      v.startsWith("ff") || // multicast
      v.startsWith("2001:db8") // documentation
    );
  }
  return true;
}

// Wazuh alert ke alag alag decoders mein source IP alag jagah hoti hai; pehli valid IP wapas
export function extractSourceIp(alertObj) {
  const d = alertObj?.data || {};
  const candidates = [d.srcip, d.src_ip, d.srcIp, d.win?.eventdata?.ipAddress, d.win?.eventdata?.sourceNetworkAddress];
  for (const c of candidates) {
    const ip = normalizeIp(typeof c === "string" ? c : "");
    if (ip) return ip;
  }
  return null;
}
