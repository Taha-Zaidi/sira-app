import mongoose from "mongoose";
import Ticket from "../models/ticket.model.js";
import User, { ROLES } from "../models/users.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { actorFromUser, INTEL_ACTOR } from "../utiles/ticketActivity.js";
import { generateTicketCode } from "../utiles/alertGrouping.js";
import { notifyUsers, notifySocStaff, recipientKey } from "../utiles/notifier.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import { enrichmentStatus } from "../utiles/enrichment/service.js";
import { lookupIndicator, describeIntel } from "../utiles/enrichment/indicatorService.js";

const VALID_SEVERITIES = ["Low", "Medium", "High", "Critical"];
const ACTIVE = ["Open", "In Progress"];
const TYPE_LABEL = { ip: "IP", domain: "Domain", url: "URL", hash: "File hash" };

// Verdict -> ticket ki shuruati severity (analyst badal sakta hai)
const severityFromVerdict = (v) => ({ malicious: "High", suspicious: "Medium" }[v] || "Low");

// GET /api/threat-intel/status
export const getStatus = asyncHandler(async (req, res) => {
  const [total, open] = await Promise.all([
    Ticket.countDocuments({ source: "threat_intel" }),
    Ticket.countDocuments({ source: "threat_intel", status: { $in: ACTIVE } }),
  ]);
  return res.status(200).json(new apiResponse(200, { ...enrichmentStatus(), tickets: { total, open } }, "TI status fetched"));
});

// POST /api/threat-intel/lookup  { indicator, refresh? }  -> sirf check, ticket nahi banta
export const lookup = asyncHandler(async (req, res) => {
  const { indicator, refresh } = req.body || {};
  const result = await lookupIndicator(indicator, { force: Boolean(refresh) });

  await logAudit(req, {
    action: AUDIT_ACTIONS.TI_LOOKUP,
    target: { type: "indicator", id: result.value, label: `${result.type}: ${result.value}` },
    details: { type: result.type, verdict: result.verdict },
  });

  // Is indicator par pehle se khula TI ticket ho to UI ko dikhane ke liye
  const existing = await Ticket.findOne({
    source: "threat_intel", "intel.indicator": result.value, status: { $in: ACTIVE },
  }).select("ticketCode status severity");

  return res.status(200).json(new apiResponse(200, { ...result, existingTicket: existing }, "Lookup complete"));
});

// POST /api/threat-intel/tickets  { indicator, severity?, assignedTo?, note? }
// Web se hi lookup + VirusTotal ka ticket
export const createIntelTicket = asyncHandler(async (req, res) => {
  const { indicator, severity, assignedTo, note } = req.body || {};

  if (severity && !VALID_SEVERITIES.includes(severity)) throw new apiError(400, "Invalid severity");
  if (note && String(note).length > 2000) throw new apiError(400, "Note must be at most 2000 characters");

  let assignee = null;
  if (assignedTo) {
    if (!mongoose.Types.ObjectId.isValid(assignedTo)) throw new apiError(400, "Invalid assignedTo user ID");
    assignee = await User.findById(assignedTo);
    if (!assignee || !assignee.isActive || ![ROLES.SOC_ANALYST, ROLES.SOC_LEAD].includes(assignee.role)) {
      throw new apiError(400, "Tickets can only be assigned to an active SOCAnalyst or SOCLead");
    }
  }

  const r = await lookupIndicator(indicator);

  // Ek hi indicator par do khule TI tickets nahi
  const dup = await Ticket.findOne({ source: "threat_intel", "intel.indicator": r.value, status: { $in: ACTIVE } }).select("ticketCode");
  if (dup) throw new apiError(409, `Ticket ${dup.ticketCode} is already open for this indicator`);

  const actor = actorFromUser(req.user);
  const detail = describeIntel(r);
  const ticketSeverity = severity || severityFromVerdict(r.verdict);
  const verdictLabel = r.verdict.charAt(0).toUpperCase() + r.verdict.slice(1);

  const ticket = await Ticket.create({
    ticketCode: generateTicketCode(),
    title: `[TI] ${TYPE_LABEL[r.type]} ${r.value.length > 70 ? `${r.value.slice(0, 67)}…` : r.value} — ${verdictLabel} (VirusTotal)`,
    description:
      `Threat Intelligence ticket created from the web console.\n` +
      `Indicator: ${r.value} (${TYPE_LABEL[r.type]})\n` +
      `Verdict: ${verdictLabel}${detail ? ` — ${detail}` : ""}\n` +
      `VirusTotal: ${r.vtLink}` +
      (note ? `\n\nAnalyst note: ${String(note).trim()}` : ""),
    severity: ticketSeverity,
    status: assignee ? "In Progress" : "Open",
    source: "threat_intel",
    category: "Threat Intel",
    intel: { indicator: r.value, indicatorType: r.type, provider: "virustotal", verdict: r.verdict },
    assignedTo: assignee ? assignee._id : null,
    createdBy: actor.actor,
    sourceIps: r.type === "ip" ? [r.value] : [],
    activity: [
      { type: "created", ...actor, note: `Created from Threat Intel lookup (${TYPE_LABEL[r.type]}: ${r.value})` },
      { type: "enrichment", ...INTEL_ACTOR, from: null, to: r.verdict, note: `Threat intel for ${r.value}: ${verdictLabel}${detail ? ` — ${detail}` : ""}` },
      ...(assignee
        ? [
            { type: "assigned", ...actor, from: null, to: assignee.name },
            { type: "status", ...actor, from: "Open", to: "In Progress" },
          ]
        : []),
    ],
  });

  await logAudit(req, {
    action: AUDIT_ACTIONS.TI_TICKET_CREATED,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { indicator: r.value, type: r.type, verdict: r.verdict, severity: ticket.severity },
  });

  if (assignee && String(assignee._id) !== recipientKey(req.user)) {
    await notifyUsers([String(assignee._id)], {
      type: "ticket_assigned",
      title: "Ticket assigned to you",
      message: `${ticket.ticketCode} · ${ticket.title} (by ${req.user.name})`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    });
  } else if (!assignee && r.verdict === "malicious") {
    await notifySocStaff(
      {
        type: "ticket_created",
        title: `[TI] Malicious ${TYPE_LABEL[r.type]}: ${ticket.ticketCode}`,
        message: `${r.value} — ${detail}`,
        severity: ticket.severity,
        link: `/dashboard/cases/${ticket._id}`,
      },
      { exclude: recipientKey(req.user) }
    );
  }

  return res.status(201).json(new apiResponse(201, { ticket, intel: r }, "Threat Intel ticket created"));
});
