import mongoose, { Schema } from "mongoose";

const ACTIVE_STATUSES = ["Open", "In Progress"];

// Frontend ke filters / forms bhi yahi lists use karte hain (GET /api/tickets/meta)
export const TICKET_SEVERITIES = ["Low", "Medium", "High", "Critical"];
export const TICKET_STATUSES = ["Open", "In Progress", "Resolved", "Closed"];
// investigation = jaanch jari hai; incident = tasdeeq shuda security incident (escalate hota hai)
export const TICKET_STAGES = ["investigation", "incident"];
export const TICKET_CATEGORIES = [
  "Malware",
  "Phishing",
  "Intrusion",
  "Brute Force",
  "Policy Violation",
  "Vulnerability",
  "Data Leak",
  "Threat Intel",
  "Other",
];

// Ticket par hone wale har badlav ki history (timeline ke liye)
const ActivitySchema = new Schema({
  type: {
    type: String,
    enum: ["created", "status", "severity", "assigned", "enrichment", "stage", "updated"],
    required: true,
  },
  actor: { type: Schema.Types.ObjectId, ref: "User", default: null },
  // Snapshot: env SuperAdmin / System ka DB user nahi hota, isliye naam/role yahin save hote hain
  actorName: { type: String, default: "System" },
  actorRole: { type: String, default: "System" },
  from: { type: String, default: null },
  to: { type: String, default: null },
  note: { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
});

const TicketSchema = new Schema(
  {
    ticketCode: { type: String, unique: true, required: true },
    alertRef: { type: Schema.Types.ObjectId, ref: "Alert", default: null },
    title: { type: String, required: true },
    description: { type: String, required: true },
    severity: {
      type: String,
      enum: TICKET_SEVERITIES,
      default: "Medium",
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: "Open",
    },

    // ---- Case management (Incident Management page) ----
    // Purane tickets mein yeh fields nahi: stage na ho to "investigation", category na ho to "Other" samjha jata hai
    stage: { type: String, enum: TICKET_STAGES, default: "investigation" },
    category: { type: String, enum: TICKET_CATEGORIES, default: "Other", index: true },
    priority: { type: String, enum: TICKET_SEVERITIES, default: "Medium" },
    analysisSummary: { type: String, default: "", maxlength: 10000 },
    remediation: { type: String, default: "", maxlength: 10000 },
    implementedRemediation: { type: String, default: "", maxlength: 10000 },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
    // Ticket kisne banaya (Employee ko apne tickets dikhane ke liye); env SuperAdmin / system = null
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },

    // Ticket ka zariya: wazuh (alert se) | manual (user ne banaya) | threat_intel (TI alert ya web se VirusTotal lookup)
    // Purane tickets mein field nahi hota; filter mein "threat_intel nahi hai" = baqi sab.
    source: { type: String, enum: ["wazuh", "manual", "threat_intel"], default: "manual", index: true },
    // Sirf TI tickets: kis indicator (IP/domain/hash/URL) par bana aur kis provider se
    intel: {
      indicator: { type: String, default: undefined },
      indicatorType: { type: String, enum: ["ip", "domain", "url", "hash"], default: undefined },
      provider: { type: String, default: undefined },
      verdict: { type: String, default: undefined },
    },

    // ---- Alert grouping ----
    // "ruleId|agent": same rule + same agent ke baar baar aane wale alerts ek active ticket mein judte hain
    groupKey: { type: String, default: undefined },
    // true sirf tab jab ticket group wala ho aur Open/In Progress ho (pre-save hook khud set karta hai)
    groupActive: { type: Boolean, default: false },
    alertCount: { type: Number, default: 1 },
    firstAlertAt: { type: Date, default: null },
    lastAlertAt: { type: Date, default: null },

    // ---- Threat intel ----
    sourceIps: { type: [String], default: [] }, // alerts ke distinct source IPs (max 20)

    comments: [
      {
        sender: { type: Schema.Types.ObjectId, ref: "User", default: null },
        senderName: { type: String, default: null },
        senderRole: { type: String, default: null },
        message: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    activity: { type: [ActivitySchema], default: [] },
  },
  { timestamps: true }
);

// Resolve/Close hote hi ticket group se nikal jata hai; us rule+agent ka agla alert naya ticket banayega
TicketSchema.pre("save", function () {
  if (this.groupKey) {
    this.groupActive = ACTIVE_STATUSES.includes(this.status);
  }
});

// List page: tareekh ke hisaab se sort + filter
TicketSchema.index({ createdAt: -1 });
TicketSchema.index({ stage: 1, status: 1, createdAt: -1 });

// Ek groupKey par ek hi ACTIVE ticket ho sakta hai. Do alerts ek sath aayen to DB hi duplicate rok deta hai.
TicketSchema.index(
  { groupKey: 1 },
  { unique: true, partialFilterExpression: { groupActive: true } }
);

const ticket = mongoose.model("Ticket", TicketSchema);
export default ticket;
