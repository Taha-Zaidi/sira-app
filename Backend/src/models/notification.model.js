import mongoose, { Schema } from "mongoose";

const THIRTY_DAYS = 60 * 60 * 24 * 30;

const NotificationSchema = new Schema({
  // User ka _id (string) ya env SuperAdmin ke liye "env-superadmin"
  recipient: { type: String, required: true },
  type: {
    type: String,
    enum: ["ticket_created", "ticket_assigned", "ticket_updated", "ticket_comment", "alert"],
    required: true,
  },
  title: { type: String, required: true },
  message: { type: String, default: "" },
  severity: { type: String, default: null }, // Low | Medium | High | Critical (optional)
  link: { type: String, default: null }, // frontend route, e.g. /dashboard/cases/<id>
  read: { type: Boolean, default: false },
  // 30 din baad MongoDB khud purani notifications delete kar deta hai
  createdAt: { type: Date, default: Date.now, expires: THIRTY_DAYS },
});

NotificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

const Notification = mongoose.model("Notification", NotificationSchema);
export default Notification;
