import crypto from "crypto";
import mongoose from "mongoose";
import Alert from "../models/Alert.model.js";
import Ticket from "../models/ticket.model.js";
import User, { ROLES } from "../models/users.model.js";
import { actorFromUser } from "../utiles/ticketActivity.js";
import { notifyUsers, recipientKey } from "../utiles/notifier.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import { extractSourceIp } from "../utiles/enrichment/ip.js";
import { queueTicketEnrichment, maxIpsPerTicket } from "../utiles/enrichment/service.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { categoryFromAlert } from "../utiles/ticketCategory.js";
import { exportFormatOf, sendExport, EXPORT_FORMATS } from "../utiles/reportDocument.js";
import { alertsExport, alertDetailExport } from "../utiles/reportModels.js";

function mapSeverity(level) {
  if (level >= 12) return "Critical";
  if (level >= 9) return "High";
  if (level >= 6) return "Medium";
  return "Low";
}

function generateTicketCode() {
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `SOC-${Date.now().toString().slice(-5)}-${randomSuffix}`;
}

// GET /api/alerts (SuperAdmin, SOCLead, SOCAnalyst)
// Severity naam -> ruleLevel range (mapSeverity ke ulat)
const LEVEL_RANGE = {
  Low: { $lt: 6 },
  Medium: { $gte: 6, $lt: 9 },
  High: { $gte: 9, $lt: 12 },
  Critical: { $gte: 12 },
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseDate = (value, endOfDay = false) => {
  if (!value) return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new apiError(400, `Invalid date: ${value}`);
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) d.setUTCHours(23, 59, 59, 999);
  return d;
};

// List aur export dono ke liye ek hi filter (query string se)
function buildAlertFilter(query) {
  const { agentName, ruleId, minLevel, source, severity, q, from, to, ticketed } = query;
  const filter = {};
  // source=threat_intel -> sirf TI alerts (VirusTotal etc.); source=wazuh -> baqi sab (purane alerts bhi)
  if (source === "threat_intel") filter.source = "threat_intel";
  else if (source === "wazuh") filter.source = { $ne: "threat_intel" };
  else if (source) throw new apiError(400, "source must be wazuh or threat_intel");
  if (agentName) filter.agentName = agentName;
  if (ruleId) filter.ruleId = String(ruleId);
  if (minLevel !== undefined) {
    const parsedMin = Number(minLevel);
    if (Number.isNaN(parsedMin)) {
      throw new apiError(400, "minLevel must be a valid number");
    }
    filter.ruleLevel = { $gte: parsedMin };
  }
  if (severity) {
    if (!LEVEL_RANGE[severity]) throw new apiError(400, "Invalid severity filter");
    filter.ruleLevel = { ...(filter.ruleLevel || {}), ...LEVEL_RANGE[severity] };
  }
  const fromDate = parseDate(from);
  const toDate = parseDate(to, true);
  if (fromDate || toDate) {
    filter.timestamp = { ...(fromDate && { $gte: fromDate }), ...(toDate && { $lte: toDate }) };
  }
  if (ticketed === "true") filter.ticketRef = { $ne: null };
  else if (ticketed === "false") filter.ticketRef = null;
  if (q && String(q).trim()) {
    const rx = { $regex: escapeRegex(String(q).trim().slice(0, 100)), $options: "i" };
    filter.$or = [{ ruleDescription: rx }, { agentName: rx }, { ruleId: rx }];
  }
  return filter;
}

export const getAlerts = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, order } = req.query;
  const filter = buildAlertFilter(req.query);

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [alerts, total] = await Promise.all([
    Alert.find(filter)
      .select("-rawAlert") // list mein bhari raw JSON nahi; detail page par alag se aata hai
      .populate("ticketRef", "ticketCode status severity alertCount")
      .sort({ timestamp: order === "asc" ? 1 : -1 }) // asc = purane pehle, warna naye pehle
      .skip(skip)
      .limit(limitNum),
    Alert.countDocuments(filter),
  ]);

  return res.status(200).json(
    new apiResponse(
      200,
      {
        alerts,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      },
      "Alerts fetched successfully"
    )
  );
});

// GET /api/alerts/export?format=csv|pdf|docx (SOC roles): list wale filters.
// CSV max 5,000 rows; PDF/Word (SIRA letterhead) max 1,000.
const ALERT_EXPORT_LIMIT = 5000;
const ALERT_DOCUMENT_LIMIT = 1000;

export const exportAlerts = asyncHandler(async (req, res) => {
  const format = exportFormatOf(req.query);
  if (!format) throw new apiError(400, `format must be one of: ${EXPORT_FORMATS.join(", ")}`);
  const limit = format === "csv" ? ALERT_EXPORT_LIMIT : ALERT_DOCUMENT_LIMIT;

  // ?ids=a,b,c -> sirf select kiye hue alerts (baqi filters ignore)
  const ids = String(req.query.ids || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (ids.length > limit) throw new apiError(400, `Select at most ${limit} alerts`);
  if (!ids.every((x) => mongoose.Types.ObjectId.isValid(x))) throw new apiError(400, "ids contains an invalid alert ID");
  const filter = ids.length ? { _id: { $in: ids } } : buildAlertFilter(req.query);

  const alerts = await Alert.find(filter)
    .select("wazuhAlertId agentId agentName ruleId ruleLevel ruleDescription timestamp source intelProvider ticketRef rawAlert.data.srcip rawAlert.data.src_ip rawAlert.data.srcIp rawAlert.data.win.eventdata.ipAddress rawAlert.data.win.eventdata.sourceNetworkAddress")
    .populate("ticketRef", "ticketCode status")
    .sort({ timestamp: -1 })
    .limit(limit)
    .lean();

  await logAudit(req, {
    action: AUDIT_ACTIONS.ALERT_EXPORTED,
    target: { type: "alert", label: `Alert ${format.toUpperCase()} export` },
    details: { rows: alerts.length, format, selected: ids.length || undefined, filters: ids.length ? undefined : req.query },
  });

  const { format: _f, tz, page: _p, limit: _l, ids: _i, ...filters } = req.query;
  const { doc, csv } = alertsExport({ alerts, query: ids.length ? {} : filters, selected: ids.length, user: req.user, tz, limit });
  return sendExport(res, { format, baseName: "sira-alerts", doc, csv });
});

// GET /api/alerts/:id/export?format=pdf|docx (SOC roles): ek alert ki poori detail
export const exportAlert = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new apiError(400, "Invalid alert ID");
  const format = exportFormatOf(req.query, ["pdf", "docx"]);
  if (!format) throw new apiError(400, "format must be pdf or docx");

  const alert = await Alert.findById(id).lean();
  if (!alert) throw new apiError(404, "Alert not found");
  const ticketFields = "ticketCode status severity alertCount";
  const ticket = alert.ticketRef
    ? await Ticket.findById(alert.ticketRef).select(ticketFields).lean()
    : await Ticket.findOne({ alertRef: alert._id }).select(ticketFields).lean();

  await logAudit(req, {
    action: AUDIT_ACTIONS.ALERT_EXPORTED,
    target: { type: "alert", id: alert._id, label: `${alert.ruleId}: ${alert.ruleDescription}`.slice(0, 200) },
    details: { format },
  });

  const { doc } = alertDetailExport({ alert, ticket, user: req.user, tz: req.query.tz });
  return sendExport(res, { format, baseName: `sira-alert-${alert.ruleId}-${String(alert._id).slice(-6)}`, doc });
});

// GET /api/alerts/:id (SuperAdmin, SOCLead, SOCAnalyst)
export const getAlertById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid alert ID");
  }

  const alert = await Alert.findById(id);
  if (!alert) {
    throw new apiError(404, "Alert not found");
  }

  const ticketFields = "ticketCode status severity assignedTo alertCount";
  const linkedTicket = alert.ticketRef
    ? await Ticket.findById(alert.ticketRef).select(ticketFields)
    : await Ticket.findOne({ alertRef: alert._id }).select(ticketFields);

  return res.status(200).json(
    new apiResponse(
      200,
      { alert, ticket: linkedTicket },
      "Alert fetched successfully"
    )
  );
});

// POST /api/alerts/:id/create-ticket (SuperAdmin, SOCLead, SOCAnalyst)
const VALID_SEVERITIES = ["Low", "Medium", "High", "Critical"];
const MAX_IPS_ON_CASE = 20;

async function resolveAssignee(assignedTo) {
  if (!assignedTo) return null;
  if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
    throw new apiError(400, "Invalid assignedTo user ID");
  }
  const assignee = await User.findById(assignedTo);
  if (!assignee || !assignee.isActive || ![ROLES.SOC_ANALYST, ROLES.SOC_LEAD].includes(assignee.role)) {
    throw new apiError(400, "Tickets can only be assigned to an active SOCAnalyst or SOCLead");
  }
  return assignee;
}

// Ek ya zyada alerts se ek case. Sab se oonche level wala alert "primary" hota hai.
async function createCaseFromAlerts(req, alerts, { severity, assignedTo } = {}) {
  const sorted = [...alerts].sort((x, y) => y.ruleLevel - x.ruleLevel || new Date(x.timestamp) - new Date(y.timestamp));
  const primary = sorted[0];
  const many = alerts.length > 1;
  const assignee = await resolveAssignee(assignedTo);
  const ticketSeverity = VALID_SEVERITIES.includes(severity) ? severity : mapSeverity(primary.ruleLevel);
  const actor = actorFromUser(req.user);

  const ips = [...new Set(alerts.map((a) => extractSourceIp(a.rawAlert)).filter(Boolean))].slice(0, MAX_IPS_ON_CASE);
  const times = alerts.map((a) => new Date(a.timestamp).getTime());
  const allIntel = alerts.every((a) => a.source === "threat_intel");
  const agents = [...new Set(alerts.map((a) => a.agentName))];
  const rules = [...new Set(alerts.map((a) => a.ruleId))];

  const ticket = await Ticket.create({
    ticketCode: generateTicketCode(),
    alertRef: primary._id,
    title: many
      ? `[Rule ${primary.ruleId}] ${primary.ruleDescription} (${primary.agentName}) + ${alerts.length - 1} related alert${alerts.length > 2 ? "s" : ""}`.slice(0, 200)
      : `[Rule ${primary.ruleId}] ${primary.ruleDescription} (${primary.agentName})`,
    description: many
      ? `Opened from ${alerts.length} selected alerts on ${agents.length} agent${agents.length > 1 ? "s" : ""} (${agents.slice(0, 5).join(", ")}${agents.length > 5 ? ", ..." : ""}), rules ${rules.slice(0, 8).join(", ")}${rules.length > 8 ? ", ..." : ""}. Highest rule level ${primary.ruleLevel}.`
      : `Escalated from Wazuh alert on agent "${primary.agentName}" (ID: ${primary.agentId}) with rule level ${primary.ruleLevel}.`,
    severity: ticketSeverity,
    status: assignee ? "In Progress" : "Open",
    source: allIntel ? "threat_intel" : "wazuh",
    category: categoryFromAlert(primary),
    ...(allIntel
      ? { intel: { provider: primary.intelProvider || undefined, indicator: ips[0] || undefined, indicatorType: ips[0] ? "ip" : undefined } }
      : {}),
    assignedTo: assignee ? assignee._id : null,
    createdBy: actor.actor,
    alertCount: alerts.length,
    firstAlertAt: new Date(Math.min(...times)),
    lastAlertAt: new Date(Math.max(...times)),
    sourceIps: ips,
    activity: [
      {
        type: "created",
        ...actor,
        note: many
          ? `Opened from ${alerts.length} selected alerts (highest: rule ${primary.ruleId}, level ${primary.ruleLevel})`
          : `Escalated from Wazuh alert (rule ${primary.ruleId}, level ${primary.ruleLevel})`,
      },
      ...(assignee
        ? [
            { type: "assigned", ...actor, from: null, to: assignee.name },
            { type: "status", ...actor, from: "Open", to: "In Progress" },
          ]
        : []),
    ],
  });

  await Alert.updateMany({ _id: { $in: alerts.map((a) => a._id) } }, { $set: { ticketRef: ticket._id } });

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_FROM_ALERT,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: many
      ? { alertIds: alerts.map((a) => String(a._id)), alerts: alerts.length, severity: ticket.severity }
      : { alertId: String(primary._id), ruleId: primary.ruleId, severity: ticket.severity },
  });

  if (ips.length) queueTicketEnrichment(ticket._id, ips.slice(0, maxIpsPerTicket()));

  if (assignee && String(assignee._id) !== recipientKey(req.user)) {
    await notifyUsers([String(assignee._id)], {
      type: "ticket_assigned",
      title: "Ticket assigned to you",
      message: `${ticket.ticketCode} · ${ticket.title} (by ${req.user.name})`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    });
  }
  return ticket;
}

// POST /api/alerts/:id/create-ticket (SOC roles)
export const createTicketFromAlert = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid alert ID");
  }
  const alert = await Alert.findById(id);
  if (!alert) {
    throw new apiError(404, "Alert not found");
  }
  const existingTicket = alert.ticketRef
    ? await Ticket.findById(alert.ticketRef).select("ticketCode")
    : await Ticket.findOne({ alertRef: alert._id }).select("ticketCode");
  if (existingTicket) {
    throw new apiError(409, `Ticket ${existingTicket.ticketCode} already exists for this alert`);
  }
  const ticket = await createCaseFromAlerts(req, [alert], req.body || {});
  return res.status(201).json(new apiResponse(201, ticket, "Ticket created from alert"));
});

// POST /api/alerts/create-ticket { alertIds: [...], severity?, assignedTo? } (SOC roles)
// Select kiye hue kai alerts se ek case.
const MAX_ALERTS_PER_CASE = 200;
export const createTicketFromAlerts = asyncHandler(async (req, res) => {
  const { alertIds, severity, assignedTo } = req.body || {};
  if (!Array.isArray(alertIds) || !alertIds.length) {
    throw new apiError(400, "alertIds must be a non-empty array");
  }
  const ids = [...new Set(alertIds.map(String))];
  if (ids.length > MAX_ALERTS_PER_CASE) {
    throw new apiError(400, `A case can be opened from at most ${MAX_ALERTS_PER_CASE} alerts at once`);
  }
  if (!ids.every((x) => mongoose.Types.ObjectId.isValid(x))) {
    throw new apiError(400, "alertIds contains an invalid ID");
  }

  const alerts = await Alert.find({ _id: { $in: ids } });
  if (alerts.length !== ids.length) {
    throw new apiError(404, `${ids.length - alerts.length} of the selected alerts no longer exist`);
  }
  const linked = alerts.filter((a) => a.ticketRef);
  if (linked.length) {
    const tickets = await Ticket.find({ _id: { $in: linked.map((a) => a.ticketRef) } }).select("ticketCode").lean();
    const codes = [...new Set(tickets.map((t) => t.ticketCode))];
    throw new apiError(
      409,
      `${linked.length} of the selected alerts already belong to a case${codes.length ? ` (${codes.slice(0, 3).join(", ")}${codes.length > 3 ? ", ..." : ""})` : ""}. Unselect them and try again.`
    );
  }

  const ticket = await createCaseFromAlerts(req, alerts, { severity, assignedTo });
  return res.status(201).json(new apiResponse(201, ticket, `Ticket created from ${alerts.length} alerts`));
});