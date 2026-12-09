import crypto from "crypto";
import { categoryFromAlert } from "./ticketCategory.js";
import { SYSTEM_ACTOR } from "./ticketActivity.js";

const RANK = { Low: 1, Medium: 2, High: 3, Critical: 4 };
const MAX_STORED_IPS = 20; // ek ticket par itne hi distinct source IPs save hote hain (document bloat se bachav)

export function mapSeverity(level) {
  if (level >= 12) return "Critical";
  if (level >= 9) return "High";
  if (level >= 6) return "Medium";
  return "Low";
}

export function generateTicketCode() {
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `SOC-${Date.now().toString().slice(-5)}-${randomSuffix}`;
}

// Same rule + same agent = same group
function buildGroupKey({ ruleId, agentId, agentName }) {
  return `${ruleId}|${agentId && agentId !== "unknown" ? agentId : agentName}`;
}

const isDup = (err, field) =>
  err?.code === 11000 && (err.keyPattern?.[field] || new RegExp(field).test(err.message || ""));

/**
 * Pehle se khule (Open/In Progress) group ticket mein is alert ko jodta hai.
 * Sab kuch atomic DB updates se hota hai (do alerts ek sath aayen to count sahi rehta hai).
 * Group ticket na mile to null.
 */
async function joinActiveGroup({ Ticket, Alert }, ctx, groupKey) {
  const { savedAlert, ruleLevel, eventTime, srcIp } = ctx;

  const base = {
    $inc: { alertCount: 1 },
    $max: { lastAlertAt: eventTime },
    $min: { firstAlertAt: eventTime },
  };

  let prev = null;
  let ipAdded = false;

  if (srcIp) {
    // "sourceIps.19 maujood nahi" = abhi 20 se kam IPs hain => naya IP jod sakte hain
    prev = await Ticket.findOneAndUpdate(
      { groupKey, groupActive: true, "sourceIps.19": { $exists: false } },
      { ...base, $addToSet: { sourceIps: srcIp } },
      { returnDocument: "before" }
    );
    ipAdded = Boolean(prev);
  }
  if (!prev) {
    prev = await Ticket.findOneAndUpdate({ groupKey, groupActive: true }, base, { returnDocument: "before" });
  }
  if (!prev) return null;

  // Naye alert ka level zyada ho to ticket ki severity upar (kabhi neeche nahi)
  const newSeverity = mapSeverity(ruleLevel);
  let escalated = false;
  let severity = prev.severity;

  if (RANK[newSeverity] > RANK[prev.severity]) {
    const r = await Ticket.updateOne(
      { _id: prev._id, severity: prev.severity }, // beech mein kisi ne badla ho to touch na karo
      {
        $set: { severity: newSeverity },
        $push: {
          activity: {
            type: "severity",
            ...SYSTEM_ACTOR,
            from: prev.severity,
            to: newSeverity,
            note: `Auto-escalated: a new alert in this group has level ${ruleLevel}`,
          },
        },
      }
    );
    if (r.modifiedCount) {
      escalated = true;
      severity = newSeverity;
    }
  }

  await Alert.updateOne({ _id: savedAlert._id }, { $set: { ticketRef: prev._id } });

  return {
    outcome: "joined",
    ticket: prev,
    severity,
    escalated,
    newIp: ipAdded && !(prev.sourceIps || []).includes(srcIp),
    previousLastAlertAt: prev.lastAlertAt,
    alertCount: (prev.alertCount || 1) + 1,
  };
}

async function createGroupTicket({ Ticket, Alert }, ctx, groupKey) {
  const { savedAlert, ruleId, ruleLevel, ruleDescription, agentId, agentName, eventTime, srcIp, ticketThreshold, source = "wazuh", provider } = ctx;

  for (let attempt = 0; ; attempt += 1) {
    try {
      const ticket = await Ticket.create({
        ticketCode: generateTicketCode(),
        alertRef: savedAlert._id,
        title: `[Rule ${ruleId}] ${ruleDescription} (${agentName})`,
        description:
          `Auto-generated from ${source === "threat_intel" ? `Threat Intel (${provider || "TI"}) alert` : "Wazuh alert"} on agent "${agentName}" (ID: ${agentId}) with rule level ${ruleLevel}.` +
          (groupKey ? " Repeated alerts for the same rule on this agent are grouped into this ticket." : ""),
        severity: mapSeverity(ruleLevel),
        status: "Open",
        source,
        category: categoryFromAlert({ source, rawAlert: savedAlert.rawAlert, ruleDescription }),
        ...(source === "threat_intel" ? { intel: { provider, indicator: srcIp || undefined, indicatorType: srcIp ? "ip" : undefined } } : {}),
        groupKey: groupKey || undefined,
        alertCount: 1,
        firstAlertAt: eventTime,
        lastAlertAt: eventTime,
        sourceIps: srcIp ? [srcIp] : [],
        activity: [
          {
            type: "created",
            ...SYSTEM_ACTOR,
            note: `Auto-created from Wazuh alert (level ${ruleLevel}, threshold ${ticketThreshold})`,
          },
        ],
      });

      await Alert.updateOne({ _id: savedAlert._id }, { $set: { ticketRef: ticket._id } });

      return { outcome: "created", ticket, severity: ticket.severity, escalated: false, newIp: Boolean(srcIp), alertCount: 1 };
    } catch (err) {
      // ticketCode ka (bohat kam) takraav: naya code bana kar dobara; baqi errors upar jayen
      if (isDup(err, "ticketCode") && attempt < 2) continue;
      throw err;
    }
  }
}

/**
 * Threshold se upar wale alert ko sahi ticket tak pohanchata hai:
 *   - us rule+agent ka active ticket hai  -> usi mein jod do ("joined")
 *   - nahi hai                            -> naya ticket ("created")
 */
export async function routeAlertToTicket(models, ctx) {
  const groupKey = ctx.groupingEnabled ? buildGroupKey(ctx) : null;

  if (groupKey) {
    const joined = await joinActiveGroup(models, ctx, groupKey);
    if (joined) return joined;
  }

  try {
    return await createGroupTicket(models, ctx, groupKey);
  } catch (err) {
    // Race: isi lamhe kisi aur request ne is group ka ticket bana diya (partial unique index ne rok diya)
    if (!(groupKey && isDup(err, "groupKey"))) throw err;
    const joined = await joinActiveGroup(models, ctx, groupKey);
    if (joined) return joined;
    return createGroupTicket(models, ctx, groupKey); // us ticket ko isi dauran resolve kar diya gaya tha
  }
}
