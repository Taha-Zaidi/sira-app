import IpIntel from "../../models/ipIntel.model.js";
import Ticket from "../../models/ticket.model.js";
import { createEnricher } from "./enricher.js";
import { getProviders } from "./providers.js";
import { isPrivateIp, normalizeIp } from "./ip.js";
import { summarizeIntel } from "./verdict.js";
import { INTEL_ACTOR } from "../ticketActivity.js";
import { notifySocStaff } from "../notifier.js";

const store = {
  find: (ip) => IpIntel.findOne({ ip }).lean(),
  save: (doc) => IpIntel.updateOne({ ip: doc.ip }, { $set: doc }, { upsert: true }),
};

let enricher = null;
const getEnricher = () =>
  (enricher ??= createEnricher({
    store,
    getProviders,
    cacheHours: Number(process.env.ENRICHMENT_CACHE_HOURS || 24),
  }));

// TI page ke liye: ek IP ki (cache wali) reputation
export const lookupIp = (ip, opts = {}) => getEnricher().enrichIp(ip, opts);

export const maxIpsPerTicket = () => Number(process.env.ENRICHMENT_MAX_IPS_PER_TICKET || 5);
const autoEscalate = () => String(process.env.ENRICHMENT_AUTO_ESCALATE ?? "true").toLowerCase() !== "false";

export function enrichmentStatus() {
  const p = getProviders();
  return {
    enabled: p.abuseipdb.enabled || p.virustotal.enabled,
    providers: { abuseipdb: p.abuseipdb.enabled, virustotal: p.virustotal.enabled },
    autoEscalate: autoEscalate(),
    maxIpsPerTicket: maxIpsPerTicket(),
  };
}

const VERDICT_LABEL = { malicious: "MALICIOUS", suspicious: "Suspicious", clean: "Clean", unknown: "Unknown" };

/**
 * Ticket ke source IPs ka reputation nikalta hai, natija ticket ki timeline mein likhta hai,
 * aur (auto mode mein) malicious IP par severity High tak badhata + SOC team ko notify karta hai.
 *   auto=true  : webhook ne trigger kiya (system actor)
 *   auto=false : analyst ne "Re-check" dabaya (actor = wo user; force refresh)
 */
export async function enrichTicketIps(ticketId, ips, { force = false, actor = null, auto = true } = {}) {
  if (!enrichmentStatus().enabled) return [];

  const ticket = await Ticket.findById(ticketId).select("ticketCode");
  if (!ticket) return [];

  const list = [...new Set((ips || []).map(normalizeIp).filter(Boolean))].slice(0, maxIpsPerTicket());
  const results = [];

  for (const ip of list) {
    let intel;
    try {
      intel = await getEnricher().enrichIp(ip, { force });
    } catch (err) {
      console.error(`[enrichment] ${ip} failed:`, err.message);
      continue;
    }
    if (!intel || intel.disabled || intel.verdict === "private") continue;
    results.push(intel);

    const failed = Object.entries(intel.providerErrors || intel.errors || {}).filter(([, e]) => e);
    const detail = summarizeIntel(intel);
    const note =
      intel.verdict === "unknown" && failed.length
        ? `Threat intel lookup for ${ip} incomplete (${failed.map(([n, e]) => `${n}: ${e}`).join(", ")}). Use Re-check to retry.`
        : `Threat intel for ${ip}: ${VERDICT_LABEL[intel.verdict]}${detail ? ` — ${detail}` : ""}`;

    await Ticket.updateOne(
      { _id: ticketId },
      { $push: { activity: { type: "enrichment", ...(actor || INTEL_ACTOR), from: null, to: intel.verdict, note } } }
    );

    if (auto && intel.verdict === "malicious") {
      if (autoEscalate()) {
        const fresh = await Ticket.findById(ticketId).select("severity");
        if (fresh && ["Low", "Medium"].includes(fresh.severity)) {
          await Ticket.updateOne(
            { _id: ticketId, severity: fresh.severity }, // sirf tab jab beech mein kisi ne badla na ho
            {
              $set: { severity: "High" },
              $push: {
                activity: {
                  type: "severity", ...INTEL_ACTOR, from: fresh.severity, to: "High",
                  note: `Auto-escalated: source IP ${ip} flagged malicious`,
                },
              },
            }
          );
        }
      }
      await notifySocStaff({
        type: "ticket_updated",
        title: `Malicious source IP on ${ticket.ticketCode}`,
        message: `${ip} — ${detail}`,
        severity: "High",
        link: `/dashboard/cases/${ticketId}`,
      });
    }
  }

  return results;
}

// Webhook ko block kiye baghair background mein chalao
export function queueTicketEnrichment(ticketId, ips) {
  if (!enrichmentStatus().enabled || !ips?.length) return;
  setImmediate(() => {
    enrichTicketIps(ticketId, ips).catch((err) =>
      console.error("[enrichment] background run failed:", err.message)
    );
  });
}

// Ticket detail page ke liye: har source IP ka status (private / pending / asli intel)
export async function getTicketIntel(sourceIps = []) {
  if (!sourceIps.length) return [];
  const docs = await IpIntel.find({ ip: { $in: sourceIps } }).select("-_id -__v -createdAt").lean();
  const byIp = new Map(docs.map((d) => [d.ip, d]));
  return sourceIps.map((ip) => {
    if (isPrivateIp(ip)) return { ip, verdict: "private" };
    return byIp.get(ip) || { ip, verdict: "pending" };
  });
}

// Threats page: top IPs ke saath cached reputation (naya lookup nahi karta)
export async function getReputationMap(ips = []) {
  const map = new Map();
  ips.filter((ip) => isPrivateIp(ip)).forEach((ip) => map.set(ip, { verdict: "private" }));
  const docs = await IpIntel.find({ ip: { $in: ips } })
    .select("ip verdict abuseipdb.score virustotal.malicious")
    .lean();
  docs.forEach((d) =>
    map.set(d.ip, {
      verdict: d.verdict,
      abuseScore: d.abuseipdb?.score ?? null,
      vtMalicious: d.virustotal?.malicious ?? null,
    })
  );
  return map;
}
