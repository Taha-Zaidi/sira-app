import "dotenv/config"; // TTL env se padhna hai; dotenv pehle load ho jaye
import mongoose, { Schema } from "mongoose";

// AUDIT_RETENTION_DAYS: default 365 din. 0 = hamesha rakho (koi auto-delete nahi).
// NOTE: TTL index sirf pehli baar bante waqt set hota hai; baad mein badalna ho to guide dekhein.
const retentionDays = Number(process.env.AUDIT_RETENTION_DAYS ?? 365);
const ttlSeconds =
  Number.isFinite(retentionDays) && retentionDays > 0
    ? Math.round(retentionDays * 24 * 60 * 60)
    : null;

const AuditLogSchema = new Schema({
  // Kisne kiya. Env SuperAdmin / System ka DB _id nahi hota, isliye naam/role snapshot save hote hain.
  actor: { type: Schema.Types.ObjectId, ref: "User", default: null },
  actorName: { type: String, default: "System" },
  actorEmail: { type: String, default: null },
  actorRole: { type: String, default: "System" },

  action: { type: String, required: true }, // e.g. auth.login, ticket.assigned
  result: { type: String, enum: ["success", "failure"], default: "success" },

  targetType: { type: String, default: null }, // user | ticket | alert | audit
  targetId: { type: String, default: null },
  targetLabel: { type: String, default: null }, // e.g. SOC-12345-ABC

  details: { type: Schema.Types.Mixed, default: {} },

  ip: { type: String, default: null },
  userAgent: { type: String, default: null },

  createdAt: ttlSeconds
    ? { type: Date, default: Date.now, expires: ttlSeconds }
    : { type: Date, default: Date.now, index: true },
});

AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ actor: 1, createdAt: -1 });

// Audit log append-only hai: application code se edit/delete ki koshish bhi fail hogi.
// (Defense-in-depth; asal hifazat ke liye DB-level permissions bhi lagayein -- guide dekhein.)
const blocked = () => {
  throw new Error("Audit logs are immutable");
};
[
  "updateOne", "updateMany", "findOneAndUpdate", "findOneAndReplace",
  "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete",
].forEach((op) => AuditLogSchema.pre(op, blocked));
AuditLogSchema.pre("save", function () {
  if (!this.isNew) blocked();
});

const AuditLog = mongoose.model("AuditLog", AuditLogSchema);
export default AuditLog;
