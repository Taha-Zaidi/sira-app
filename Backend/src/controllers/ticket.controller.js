import crypto from "crypto";
import mongoose from "mongoose";
import Ticket, {
  TICKET_CATEGORIES,
  TICKET_SEVERITIES,
  TICKET_STAGES,
  TICKET_STATUSES,
} from "../models/ticket.model.js";
import User, { ROLES } from "../models/users.model.js";
import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiError } from "../utiles/apiError.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { actorFromUser, senderFromUser } from "../utiles/ticketActivity.js";
import { notifyUsers, notifySocStaff, keyOf, recipientKey } from "../utiles/notifier.js";
import Alert from "../models/Alert.model.js";
import { AUDIT_ACTIONS, logAudit } from "../utiles/audit.js";
import { enrichTicketIps, enrichmentStatus, getTicketIntel } from "../utiles/enrichment/service.js";
import { INTEL_ACTOR } from "../utiles/ticketActivity.js";
import { exportFormatOf, sendExport, EXPORT_FORMATS } from "../utiles/reportDocument.js";
import { casesExport } from "../utiles/reportModels.js";

const VALID_SEVERITIES = TICKET_SEVERITIES;
const VALID_STATUSES = TICKET_STATUSES;
const MAX_COMMENT_LENGTH = 5000;
const MAX_TEXT_LENGTH = 10000;
const MAX_BULK = 100;
const EXPORT_LIMIT = 5000;
// PDF/Word are meant to be read, so keep them to a printable size.
const DOCUMENT_EXPORT_LIMIT = 1000;
const SOC_ROLES = [ROLES.SUPER_ADMIN, ROLES.SOC_LEAD, ROLES.SOC_ANALYST];
const ASSIGNABLE_ROLES = [ROLES.SOC_ANALYST, ROLES.SOC_LEAD];
// List mein sirf in fields par sort (user input seedha $sort mein nahi jata)
const SORTABLE = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  severity: "severity",
  status: "status",
  title: "title",
  category: "category",
  ticketCode: "ticketCode",
};
// Free-text fields jo PATCH /:id se badle ja sakte hain
const EDITABLE_TEXT = ["title", "description", "analysisSummary", "remediation", "implementedRemediation"];

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseDate = (value, endOfDay = false) => {
  if (!value) return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new apiError(400, `Invalid date: ${value}`);
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) d.setUTCHours(23, 59, 59, 999);
  return d;
};

// Purane tickets mein stage/category field nahi hota: unhein default value wala samjha jata hai
const stageFilter = (stage) => (stage === "incident" ? "incident" : { $ne: "incident" });
const categoryFilter = (category) => (category === "Other" ? { $in: ["Other", null] } : category);

const validateAssignee = async (assignedTo) => {
  if (!assignedTo) return null;
  if (!mongoose.Types.ObjectId.isValid(assignedTo)) throw new apiError(400, "Invalid assignedTo user ID");
  const assignee = await User.findById(assignedTo);
  if (!assignee || !assignee.isActive || !ASSIGNABLE_ROLES.includes(assignee.role)) {
    throw new apiError(400, "Tickets can only be assigned to an active SOCAnalyst or SOCLead");
  }
  return assignee;
};

const cleanText = (value, field) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new apiError(400, `${field} must be text`);
  const text = value.trim();
  if (text.length > MAX_TEXT_LENGTH) throw new apiError(400, `${field} must be at most ${MAX_TEXT_LENGTH} characters`);
  return text;
};

/**
 * Query string -> mongo filter. List aur CSV export dono yahi use karte hain.
 * Employee ko sirf apne (banaye / assign / comment kiye) tickets milte hain.
 */
function buildTicketFilter(query, user) {
  const { status, severity, assignedTo, source, stage, category, q, from, to, unassigned } = query;
  const and = [];

  // source=threat_intel -> sirf TI tickets; source=wazuh -> TI ke ilawa baqi sab (Wazuh + manual + purane)
  if (source === "threat_intel") {
    if (user.role === ROLES.EMPLOYEE) throw new apiError(403, "Access denied");
    and.push({ source: "threat_intel" });
  } else if (source === "wazuh") {
    and.push({ source: { $ne: "threat_intel" } });
  } else if (source === "manual") {
    and.push({ source: "manual" });
  } else if (source) {
    throw new apiError(400, "source must be wazuh, manual or threat_intel");
  }

  if (status) {
    // "active" = Open + In Progress, "closed" = Resolved + Closed (dashboard links ke liye)
    if (status === "active") and.push({ status: { $in: ["Open", "In Progress"] } });
    else if (status === "closed") and.push({ status: { $in: ["Resolved", "Closed"] } });
    else if (VALID_STATUSES.includes(status)) and.push({ status });
    else throw new apiError(400, "Invalid ticket status filter");
  }

  if (severity) {
    if (!VALID_SEVERITIES.includes(severity)) throw new apiError(400, "Invalid ticket severity filter");
    and.push({ severity });
  }

  if (stage) {
    if (!TICKET_STAGES.includes(stage)) throw new apiError(400, "stage must be investigation or incident");
    and.push({ stage: stageFilter(stage) });
  }

  if (category) {
    if (!TICKET_CATEGORIES.includes(category)) throw new apiError(400, "Invalid category filter");
    and.push({ category: categoryFilter(category) });
  }

  const fromDate = parseDate(from);
  const toDate = parseDate(to, true);
  if (fromDate || toDate) {
    and.push({ createdAt: { ...(fromDate && { $gte: fromDate }), ...(toDate && { $lte: toDate }) } });
  }

  if (q && String(q).trim()) {
    const rx = { $regex: escapeRegex(String(q).trim().slice(0, 100)), $options: "i" };
    and.push({ $or: [{ title: rx }, { ticketCode: rx }, { "intel.indicator": rx }, { sourceIps: rx }] });
  }

  if (user.role === ROLES.EMPLOYEE) {
    and.push({
      $or: [
        { createdBy: user._id },
        { assignedTo: user._id },
        { "comments.sender": user._id },
      ],
    });
  } else if (assignedTo === "me") {
    // env SuperAdmin ka DB _id nahi, us ko koi ticket assign nahi ho sakta: khali nateeja
    and.push(user.isEnvSuperAdmin ? { _id: null } : { assignedTo: user._id });
  } else if (assignedTo) {
    if (!mongoose.Types.ObjectId.isValid(assignedTo)) throw new apiError(400, "Invalid assignedTo user ID");
    and.push({ assignedTo });
  } else if (unassigned === "true") {
    and.push({ assignedTo: null });
  }

  return and.length ? { $and: and } : {};
}

const sortFrom = (query) => {
  const field = SORTABLE[query.sort] || "createdAt";
  const dir = query.order === "asc" ? 1 : -1;
  return field === "createdAt" ? { createdAt: dir } : { [field]: dir, createdAt: -1 };
};

// Analyst sirf apne ya unassigned ticket badal sakta hai
const assertAnalystCanEdit = (ticket, user) => {
  if (
    user.role === ROLES.SOC_ANALYST &&
    ticket.assignedTo &&
    String(ticket.assignedTo) !== String(user._id)
  ) {
    throw new apiError(403, "Ticket is assigned to another analyst");
  }
};

function generateTicketCode() {
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `SOC-${Date.now().toString().slice(-5)}-${randomSuffix}`;
}

// populated ya unpopulated dono tarah ki value se id string nikalta hai
const idOf = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);

// Employee sirf wohi ticket dekh/comment kar sakta hai jo usne banaya, jo usay assign hua,
// ya jisme wo pehle comment kar chuka ho (purane tickets ke liye)
const employeeCanAccess = (ticket, user) => {
  const uid = String(user._id);
  return (
    idOf(ticket.createdBy) === uid ||
    idOf(ticket.assignedTo) === uid ||
    ticket.comments.some((c) => idOf(c.sender) === uid)
  );
};

// POST /api/tickets (All authenticated roles)
export const createTicket = asyncHandler(async (req, res) => {
  const {
    title, description, severity, alertRef, category, priority, stage, assignedTo,
    analysisSummary, remediation, implementedRemediation,
  } = req.body || {};

  if (typeof title !== "string" || !title.trim() || typeof description !== "string" || !description.trim()) {
    throw new apiError(400, "Title and description are required");
  }
  if (title.trim().length > 300) throw new apiError(400, "Title must be at most 300 characters");
  if (category && !TICKET_CATEGORIES.includes(category)) throw new apiError(400, "Invalid category");
  if (priority && !VALID_SEVERITIES.includes(priority)) throw new apiError(400, "Invalid priority");
  if (stage && !TICKET_STAGES.includes(stage)) throw new apiError(400, "stage must be investigation or incident");

  let ticketSeverity = VALID_SEVERITIES.includes(severity) ? severity : "Medium";

  const isEmployee = req.user.role === ROLES.EMPLOYEE;
  if (isEmployee && ticketSeverity === "Critical") {
    ticketSeverity = "High";
  }

  // Sirf SuperAdmin / SOCLead banate waqt assign kar sakte hain (PATCH /:id/assign wala hi rule)
  if (assignedTo && ![ROLES.SUPER_ADMIN, ROLES.SOC_LEAD].includes(req.user.role)) {
    throw new apiError(403, "Only SuperAdmin or SOCLead can assign tickets");
  }
  const assignee = await validateAssignee(assignedTo);

  const actor = actorFromUser(req.user);

  const ticket = await Ticket.create({
    ticketCode: generateTicketCode(),
    alertRef: alertRef && mongoose.Types.ObjectId.isValid(alertRef) ? alertRef : null,
    title: title.trim(),
    description: description.trim(),
    severity: ticketSeverity,
    priority: priority || ticketSeverity,
    category: category || "Other",
    // Employee ki shikayat hamesha investigation se shuru hoti hai; SOC seedha incident bhi khol sakta hai
    stage: isEmployee ? "investigation" : stage || "investigation",
    ...(isEmployee
      ? {}
      : {
          analysisSummary: cleanText(analysisSummary, "analysisSummary") || "",
          remediation: cleanText(remediation, "remediation") || "",
          implementedRemediation: cleanText(implementedRemediation, "implementedRemediation") || "",
        }),
    status: assignee ? "In Progress" : "Open",
    source: "manual",
    createdBy: actor.actor,
    assignedTo: assignee ? assignee._id : null,
    activity: [
      { type: "created", ...actor },
      ...(assignee
        ? [
            { type: "assigned", ...actor, from: null, to: assignee.name },
            { type: "status", ...actor, from: "Open", to: "In Progress" },
          ]
        : []),
    ],
  });

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_CREATED,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { severity: ticket.severity, title: ticket.title },
  });

  if (isEmployee) {
    await notifySocStaff({
      type: "ticket_created",
      title: `New ticket from ${req.user.name}`,
      message: `${ticket.ticketCode} · ${ticket.title}`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    });
  }

  if (assignee && String(assignee._id) !== recipientKey(req.user)) {
    await notifyUsers([String(assignee._id)], {
      type: "ticket_assigned",
      title: "Ticket assigned to you",
      message: `${ticket.ticketCode} · ${ticket.title} (by ${req.user.name})`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    });
  }

  return res
    .status(201)
    .json(new apiResponse(201, ticket, "Ticket created successfully"));
});

// GET /api/tickets (SOC roles see all; Employee sees only own/assigned tickets)
export const getTickets = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const filter = buildTicketFilter(req.query, req.user);

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .select("-activity -comments -analysisSummary -remediation -implementedRemediation")
      .populate("assignedTo", "name email role")
      .populate("alertRef", "ruleId ruleLevel agentName")
      .sort(sortFrom(req.query))
      .skip(skip)
      .limit(limitNum),
    Ticket.countDocuments(filter),
  ]);

  return res.status(200).json(
    new apiResponse(
      200,
      {
        tickets,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      },
      "Tickets fetched successfully"
    )
  );
});

// GET /api/tickets/:id
export const getTicketById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid ticket ID");
  }

  const ticket = await Ticket.findById(id)
    .populate("assignedTo", "name email role")
    .populate("createdBy", "name email role")
    .populate("alertRef", "ruleId ruleLevel ruleDescription agentName agentId timestamp")
    .populate("comments.sender", "name email role")
    .populate("activity.actor", "name email role");

  if (!ticket) {
    throw new apiError(404, "Ticket not found");
  }

  if (req.user.role === ROLES.EMPLOYEE && !employeeCanAccess(ticket, req.user)) {
    throw new apiError(403, "Access denied to this ticket");
  }

  const data = ticket.toObject();

  if (req.user.role === ROLES.EMPLOYEE) {
    // Threat-intel / grouping internal SOC maloomat hai: Employee ko nahi dikhana
    delete data.sourceIps;
    delete data.groupKey;
    data.activity = (data.activity || [])
      .filter((a) => a.type !== "enrichment")
      .map((a) => (a.actorName === INTEL_ACTOR.actorName ? { ...a, note: null } : a));
  } else {
    data.enrichment = await getTicketIntel(data.sourceIps || []);
  }

  return res
    .status(200)
    .json(new apiResponse(200, data, "Ticket fetched successfully"));
});

// PATCH /api/tickets/:id/assign (SuperAdmin & SOCLead)
export const assignTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { userId } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new apiError(400, "Valid ticket ID and userId are required");
  }

  const [ticket, assignee] = await Promise.all([
    Ticket.findById(id),
    User.findById(userId),
  ]);

  if (!ticket) throw new apiError(404, "Ticket not found");
  if (!assignee || !assignee.isActive) {
    throw new apiError(404, "Target user not found or inactive");
  }

  if (![ROLES.SOC_ANALYST, ROLES.SOC_LEAD].includes(assignee.role)) {
    throw new apiError(400, "Tickets can only be assigned to SOCAnalyst or SOCLead");
  }

  if (ticket.assignedTo && String(ticket.assignedTo) === String(assignee._id)) {
    return res
      .status(200)
      .json(new apiResponse(200, ticket, "Ticket is already assigned to this user"));
  }

  const previous = ticket.assignedTo
    ? await User.findById(ticket.assignedTo).select("name")
    : null;

  const actor = actorFromUser(req.user);

  ticket.assignedTo = assignee._id;
  ticket.activity.push({
    type: "assigned",
    ...actor,
    from: previous?.name || null,
    to: assignee.name,
  });

  if (ticket.status === "Open") {
    ticket.status = "In Progress";
    ticket.activity.push({ type: "status", ...actor, from: "Open", to: "In Progress" });
  }

  await ticket.save();

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_ASSIGNED,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { from: previous?.name || null, to: assignee.name, toUserId: String(assignee._id) },
  });

  if (String(assignee._id) !== recipientKey(req.user)) {
    await notifyUsers([String(assignee._id)], {
      type: "ticket_assigned",
      title: "Ticket assigned to you",
      message: `${ticket.ticketCode} · ${ticket.title} (by ${req.user.name})`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    });
  }

  return res
    .status(200)
    .json(new apiResponse(200, ticket, "Ticket assigned successfully"));
});

// PATCH /api/tickets/:id/status (SuperAdmin, SOCLead, or SOCAnalyst)
export const updateTicketStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, severity } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid ticket ID");
  }

  if (!status && !severity) {
    throw new apiError(400, "status or severity is required");
  }

  if (status && !VALID_STATUSES.includes(status)) {
    throw new apiError(400, "Invalid ticket status");
  }

  if (severity && !VALID_SEVERITIES.includes(severity)) {
    throw new apiError(400, "Invalid ticket severity");
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    throw new apiError(404, "Ticket not found");
  }

  assertAnalystCanEdit(ticket, req.user);

  const actor = actorFromUser(req.user);
  const events = [];

  if (status && status !== ticket.status) {
    events.push({ type: "status", ...actor, from: ticket.status, to: status });
    ticket.status = status;
  }

  if (severity && severity !== ticket.severity) {
    events.push({ type: "severity", ...actor, from: ticket.severity, to: severity });
    ticket.severity = severity;
  }

  if (events.length === 0) {
    return res
      .status(200)
      .json(new apiResponse(200, ticket, "No changes were made"));
  }

  // Unassigned ticket par kaam shuru karne wala analyst khud assignee ban jata hai
  if (req.user.role === ROLES.SOC_ANALYST && !ticket.assignedTo) {
    ticket.assignedTo = req.user._id;
    events.unshift({ type: "assigned", ...actor, from: null, to: req.user.name });
  }

  events.forEach((e) => ticket.activity.push(e));
  await ticket.save();

  const changes = events
    .filter((e) => e.type === "status" || e.type === "severity")
    .map((e) => `${e.type === "status" ? "Status" : "Severity"}: ${e.from} → ${e.to}`);

  for (const e of events) {
    if (e.type === "status" || e.type === "severity") {
      await logAudit(req, {
        action: e.type === "status" ? AUDIT_ACTIONS.TICKET_STATUS : AUDIT_ACTIONS.TICKET_SEVERITY,
        target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
        details: { from: e.from, to: e.to },
      });
    }
  }

  const me = recipientKey(req.user);
  await notifyUsers(
    [keyOf(ticket.assignedTo), keyOf(ticket.createdBy)].filter((k) => k && k !== me),
    {
      type: "ticket_updated",
      title: `${ticket.ticketCode} updated`,
      message: `${changes.join(" · ")} — by ${req.user.name}`,
      severity: ticket.severity,
      link: `/dashboard/cases/${ticket._id}`,
    }
  );

  return res
    .status(200)
    .json(new apiResponse(200, ticket, "Ticket updated successfully"));
});

// POST /api/tickets/:id/comments (Authenticated users, env SuperAdmin included)
export const addTicketComment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { message } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid ticket ID");
  }

  if (typeof message !== "string" || !message.trim()) {
    throw new apiError(400, "Comment message is required");
  }

  if (message.trim().length > MAX_COMMENT_LENGTH) {
    throw new apiError(400, `Comment must be at most ${MAX_COMMENT_LENGTH} characters`);
  }

  const ticket = await Ticket.findById(id);
  if (!ticket) {
    throw new apiError(404, "Ticket not found");
  }

  if (req.user.role === ROLES.EMPLOYEE && !employeeCanAccess(ticket, req.user)) {
    throw new apiError(403, "You can only comment on tickets assigned to you or started by you");
  }

  ticket.comments.push({
    ...senderFromUser(req.user),
    message: message.trim(),
  });

  await ticket.save();

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_COMMENT,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { length: message.trim().length }, // comment ka matn audit mein nahi likhte
  });

  const me = recipientKey(req.user);
  const preview =
    message.trim().length > 120 ? `${message.trim().slice(0, 120)}…` : message.trim();
  const payload = {
    type: "ticket_comment",
    title: `New comment on ${ticket.ticketCode}`,
    message: `${req.user.name}: ${preview}`,
    severity: ticket.severity,
    link: `/dashboard/cases/${ticket._id}`,
  };

  // Assignee + ticket banane wale ko; agar Employee ne unassigned ticket par likha to poori SOC team ko
  await notifyUsers(
    [keyOf(ticket.assignedTo), keyOf(ticket.createdBy)].filter((k) => k && k !== me),
    payload
  );
  if (!ticket.assignedTo && req.user.role === ROLES.EMPLOYEE) {
    await notifySocStaff(payload, { exclude: me });
  }

  return res
    .status(201)
    .json(new apiResponse(201, ticket.comments, "Comment added successfully"));
});

// GET /api/tickets/:id/alerts?limit=10 (SOC roles): is ticket mein grouped alerts
export const getTicketAlerts = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid ticket ID");
  }

  const ticket = await Ticket.findById(id).select("alertRef alertCount firstAlertAt lastAlertAt");
  if (!ticket) throw new apiError(404, "Ticket not found");

  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  // purane tickets (jin ke alerts par ticketRef nahi) ke liye original alertRef bhi shamil
  const filter = { $or: [{ ticketRef: ticket._id }, ...(ticket.alertRef ? [{ _id: ticket.alertRef }] : [])] };

  const [alerts, total] = await Promise.all([
    Alert.find(filter)
      .select("ruleId ruleLevel ruleDescription agentName timestamp rawAlert.data.srcip")
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean(),
    Alert.countDocuments(filter),
  ]);

  return res.status(200).json(
    new apiResponse(
      200,
      {
        total,
        alertCount: ticket.alertCount || 1,
        firstAlertAt: ticket.firstAlertAt,
        lastAlertAt: ticket.lastAlertAt,
        alerts: alerts.map((a) => ({
          _id: a._id,
          ruleId: a.ruleId,
          ruleLevel: a.ruleLevel,
          ruleDescription: a.ruleDescription,
          agentName: a.agentName,
          timestamp: a.timestamp,
          srcIp: a.rawAlert?.data?.srcip || null,
        })),
      },
      "Ticket alerts fetched successfully"
    )
  );
});

// POST /api/tickets/:id/enrich (SOC roles): source IPs ka reputation dobara check
// Background mein chalta hai (VirusTotal free API ke rate-limit se lamba time lag sakta hai) -> 202
export const enrichTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new apiError(400, "Invalid ticket ID");
  }

  if (!enrichmentStatus().enabled) {
    throw new apiError(
      400,
      "Threat intelligence is not configured. Set ABUSEIPDB_API_KEY and/or VIRUSTOTAL_API_KEY in the backend .env"
    );
  }

  const ticket = await Ticket.findById(id).select("ticketCode sourceIps");
  if (!ticket) throw new apiError(404, "Ticket not found");

  if (!ticket.sourceIps?.length) {
    throw new apiError(400, "This ticket has no source IPs to check");
  }

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_ENRICHED,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { ips: ticket.sourceIps },
  });

  const actor = actorFromUser(req.user);
  setImmediate(() => {
    enrichTicketIps(ticket._id, ticket.sourceIps, { force: true, auto: false, actor }).catch((err) =>
      console.error("[enrichment] manual re-check failed:", err.message)
    );
  });

  return res.status(202).json(new apiResponse(202, { queued: true }, "Threat intel re-check started"));
});


// GET /api/tickets/meta : forms / filters ke dropdowns (frontend mein lists dobara hard-code na hon)
export const getTicketMeta = asyncHandler(async (req, res) => {
  return res.status(200).json(
    new apiResponse(
      200,
      {
        severities: TICKET_SEVERITIES,
        statuses: TICKET_STATUSES,
        stages: TICKET_STAGES,
        categories: TICKET_CATEGORIES,
      },
      "Ticket metadata fetched"
    )
  );
});

// PATCH /api/tickets/:id  (SOC roles): title / description / category / priority / analysis / remediation
export const updateTicketDetails = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new apiError(400, "Invalid ticket ID");

  const body = req.body || {};
  const ticket = await Ticket.findById(id);
  if (!ticket) throw new apiError(404, "Ticket not found");
  assertAnalystCanEdit(ticket, req.user);

  const changed = [];

  for (const field of EDITABLE_TEXT) {
    const value = cleanText(body[field], field);
    if (value === undefined) continue;
    if ((field === "title" || field === "description") && !value) {
      throw new apiError(400, `${field} cannot be empty`);
    }
    if (field === "title" && value.length > 300) throw new apiError(400, "Title must be at most 300 characters");
    if ((ticket[field] || "") !== value) {
      ticket[field] = value;
      changed.push(field);
    }
  }

  if (body.category !== undefined) {
    if (!TICKET_CATEGORIES.includes(body.category)) throw new apiError(400, "Invalid category");
    if ((ticket.category || "Other") !== body.category) {
      ticket.category = body.category;
      changed.push("category");
    }
  }

  if (body.priority !== undefined) {
    if (!VALID_SEVERITIES.includes(body.priority)) throw new apiError(400, "Invalid priority");
    if ((ticket.priority || "Medium") !== body.priority) {
      ticket.priority = body.priority;
      changed.push("priority");
    }
  }

  if (!changed.length) {
    return res.status(200).json(new apiResponse(200, ticket, "No changes were made"));
  }

  const actor = actorFromUser(req.user);
  ticket.activity.push({ type: "updated", ...actor, note: `Updated: ${changed.join(", ")}` });
  await ticket.save();

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_UPDATED,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { fields: changed },
  });

  return res.status(200).json(new apiResponse(200, ticket, "Ticket updated successfully"));
});

// PATCH /api/tickets/:id/stage  { stage } (SOC roles): investigation <-> incident
export const updateTicketStage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { stage } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(id)) throw new apiError(400, "Invalid ticket ID");
  if (!TICKET_STAGES.includes(stage)) throw new apiError(400, "stage must be investigation or incident");

  const ticket = await Ticket.findById(id);
  if (!ticket) throw new apiError(404, "Ticket not found");
  assertAnalystCanEdit(ticket, req.user);

  const current = ticket.stage || "investigation";
  if (current === stage) {
    return res.status(200).json(new apiResponse(200, ticket, "No changes were made"));
  }

  const actor = actorFromUser(req.user);
  ticket.stage = stage;
  ticket.activity.push({ type: "stage", ...actor, from: current, to: stage });
  await ticket.save();

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_STAGE,
    target: { type: "ticket", id: ticket._id, label: ticket.ticketCode },
    details: { from: current, to: stage },
  });

  const me = recipientKey(req.user);
  const payload = {
    type: "ticket_updated",
    title: stage === "incident" ? `${ticket.ticketCode} escalated to incident` : `${ticket.ticketCode} moved back to investigation`,
    message: `${ticket.title} — by ${req.user.name}`,
    severity: ticket.severity,
    link: `/dashboard/cases/${ticket._id}`,
  };
  await notifyUsers([keyOf(ticket.assignedTo)].filter((k) => k && k !== me), payload);
  if (stage === "incident" && ["High", "Critical"].includes(ticket.severity)) {
    await notifySocStaff(payload, { exclude: me });
  }

  return res.status(200).json(new apiResponse(200, ticket, `Ticket moved to ${stage}`));
});

// PATCH /api/tickets/bulk/status  { ids: [], status } (SuperAdmin & SOCLead)
// Har ticket alag save hota hai taake pre-save hook (alert grouping) aur timeline sahi rahen.
export const bulkUpdateStatus = asyncHandler(async (req, res) => {
  const { ids, status } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new apiError(400, "ids must be a non-empty array");
  if (ids.length > MAX_BULK) throw new apiError(400, `At most ${MAX_BULK} tickets at once`);
  if (!VALID_STATUSES.includes(status)) throw new apiError(400, "Invalid ticket status");

  const validIds = [...new Set(ids.map(String))].filter((x) => mongoose.Types.ObjectId.isValid(x));
  if (!validIds.length) throw new apiError(400, "No valid ticket IDs");

  const tickets = await Ticket.find({ _id: { $in: validIds } });
  const actor = actorFromUser(req.user);
  const updated = [];

  for (const ticket of tickets) {
    if (ticket.status === status) continue;
    const from = ticket.status;
    ticket.status = status;
    ticket.activity.push({ type: "status", ...actor, from, to: status, note: "Bulk update" });
    await ticket.save();
    updated.push(ticket);
  }

  if (updated.length) {
    await logAudit(req, {
      action: AUDIT_ACTIONS.TICKET_BULK_STATUS,
      target: { type: "ticket", label: `${updated.length} tickets` },
      details: { status, tickets: updated.map((t) => t.ticketCode) },
    });
  }

  return res.status(200).json(
    new apiResponse(
      200,
      { matched: tickets.length, updated: updated.length, ids: updated.map((t) => t._id) },
      `${updated.length} ticket(s) updated`
    )
  );
});

// CSV injection se bachav: =,+,-,@ se shuru hone wale cells ko ' laga do
// GET /api/tickets/export?format=csv|pdf|docx (SOC roles): wahi filters jo list ke.
// CSV max 5,000 rows; PDF/Word (SIRA letterhead) max 1,000.
export const exportTickets = asyncHandler(async (req, res) => {
  const format = exportFormatOf(req.query);
  if (!format) throw new apiError(400, `format must be one of: ${EXPORT_FORMATS.join(", ")}`);
  const limit = format === "csv" ? EXPORT_LIMIT : DOCUMENT_EXPORT_LIMIT;

  const filter = buildTicketFilter(req.query, req.user);
  const tickets = await Ticket.find(filter)
    .select("ticketCode title stage category severity priority status source assignedTo alertCount sourceIps createdAt updatedAt")
    .populate("assignedTo", "name")
    .sort(sortFrom(req.query))
    .limit(limit)
    .lean();

  await logAudit(req, {
    action: AUDIT_ACTIONS.TICKET_EXPORTED,
    target: { type: "ticket", label: `Ticket ${format.toUpperCase()} export` },
    details: { rows: tickets.length, format, filters: req.query },
  });

  const { format: _f, tz, page: _p, limit: _l, sort: _s, order: _o, ...filters } = req.query;
  const { doc, csv } = casesExport({ tickets, query: filters, user: req.user, tz, limit });
  return sendExport(res, { format, baseName: "sira-cases", doc, csv });
});
