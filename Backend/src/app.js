import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { apiError } from "./utiles/apiError.js";
import authRoutes from "./routes/userAuth.route.js";
import wazuhWebhook from './routes/wazuhWebhook.route.js'
import alertRoutes from "./routes/alert.route.js";
import ticketRoutes from "./routes/ticket.route.js";
import statsRoutes from "./routes/stats.route.js";
import notificationRoutes from "./routes/notification.route.js";
import auditRoutes from "./routes/audit.route.js";
import enrichmentRoutes from "./routes/enrichment.route.js";
import threatIntelRoutes from "./routes/threatIntel.route.js"
import permissionRoutes from "./routes/permission.route.js";
import reportRoutes from "./routes/report.route.js";


const app = express();

// Reverse proxy (nginx/Cloudflare) ke peeche chalayein to TRUST_PROXY=1 set karein, warna audit log
// mein har IP proxy ka aayega. Direct chalayein to khali chhor dein (spoofed X-Forwarded-For se bachav).
if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
}

app.use(cors({
  origin: process.env.CORS_ORIGIN,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-wazuh-secret"],
  exposedHeaders: ["Content-Disposition"],
  credentials: true
}))

// Wazuh alerts (khaas kar full_log ke sath) 16kb se bade ho sakte hain, aur global limit unhe 413 se reject kar deti hai.
// Isliye SIRF webhook ke liye bari limit; lekin pehle secret check, taake bina authentication koi bari body na bhej sake.
const webhookGuard = (req, res, next) => {
  const given = Buffer.from(String(req.headers["x-wazuh-secret"] || ""));
  const expected = Buffer.from(String(process.env.WAZUH_WEBHOOK_SECRET || ""));
  const valid = expected.length > 0 && given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (!valid) return next(new apiError(401, "Unauthorized webhook request"));
  next();
};
app.use("/api/webhooks", webhookGuard, express.json({ limit: process.env.WEBHOOK_BODY_LIMIT || "2mb" }));

// Client report ka body bara hota hai (har case ki description + analysis + remediation,
// 100 cases tak). Global 16kb limit usay 413 se reject kar deti hai, is liye SIRF
// /api/reports ke liye bari limit. body-parser parsed body ko dobara parse nahi karta,
// to neeche wala global parser is route par no-op hai.
app.use("/api/reports", express.json({ limit: process.env.REPORT_BODY_LIMIT || "2mb" }));

app.use(express.json({ limit: "16kb" }))
app.use(express.urlencoded({ extended: true, limit: "16kb" }))
app.use(express.static("public"))
app.use(cookieParser())
app.use("/api/webhooks", wazuhWebhook)
app.use("/api/auth", authRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api/enrichment", enrichmentRoutes);
app.use("/api/threat-intel", threatIntelRoutes)
app.use("/api/permissions", permissionRoutes);
app.use("/api/reports", reportRoutes);

// Health check: 404 handler se PEHLE hona chahiye, warna kabhi nahi chalega
app.get('/', (req, res) => {
  res.send('Hello World')
})

app.use((req, res, next) => {
  next(new apiError(404, `Route ${req.originalUrl} not found`));
});

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal Server Error";
  const errors = err.errors || [];

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    data: null,
    errors,
  });
});


export { app }