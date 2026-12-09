import { Router } from "express";
import {
  getAuditLogs,
  getAuditSummary,
  exportAuditLogs,
} from "../controllers/audit.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

// Kaun logs dekh sakta hai: Roles and permissions page > Audit and sign-in logs
router.use(protect, requireFeature("audit.view"));

router.get("/", getAuditLogs);
router.get("/summary", getAuditSummary);
router.get("/export", exportAuditLogs);

export default router;
