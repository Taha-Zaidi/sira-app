import Notification from "../models/notification.model.js";
import User, { ROLES } from "../models/users.model.js";
import { sendToUser } from "./sseHub.js";

// req.user -> notification recipient key (env SuperAdmin ka DB _id nahi hota)
export const recipientKey = (user) =>
  user.isEnvSuperAdmin ? "env-superadmin" : String(user._id);

// ObjectId / populated doc / null -> string key ya null
export const keyOf = (v) => (v ? (v._id ? String(v._id) : String(v)) : null);

async function socStaffKeys() {
  const users = await User.find({
    isActive: true,
    role: { $in: [ROLES.SUPER_ADMIN, ROLES.SOC_LEAD, ROLES.SOC_ANALYST] },
  }).select("_id");

  const keys = users.map((u) => String(u._id));
  if (process.env.SUPER_ADMIN_EMAIL && process.env.SUPER_ADMIN_PASSWORD) {
    keys.push("env-superadmin");
  }
  return keys;
}

const toClient = (doc) => ({
  _id: String(doc._id),
  type: doc.type,
  title: doc.title,
  message: doc.message,
  severity: doc.severity,
  link: doc.link,
  read: doc.read,
  createdAt: doc.createdAt,
});

// Notification save karta hai aur jo recipients abhi online hain unhe turant push karta hai.
// Kabhi throw nahi karta: notification fail hone se asal kaam (ticket/webhook) nahi rukna chahiye.
export async function notifyUsers(recipients, payload) {
  try {
    const keys = [...new Set((recipients || []).filter(Boolean).map(String))];
    if (keys.length === 0) return 0;

    const docs = await Notification.insertMany(
      keys.map((recipient) => ({ recipient, ...payload }))
    );
    docs.forEach((d) => sendToUser(d.recipient, "notification", toClient(d)));
    return docs.length;
  } catch (err) {
    console.error("[notifier] failed to send notification:", err.message);
    return 0;
  }
}

export async function notifySocStaff(payload, { exclude } = {}) {
  try {
    const keys = (await socStaffKeys()).filter((k) => k !== exclude);
    return await notifyUsers(keys, payload);
  } catch (err) {
    console.error("[notifier] failed to notify SOC staff:", err.message);
    return 0;
  }
}