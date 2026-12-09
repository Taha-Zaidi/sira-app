import { Router } from "express";
import { exportClientReport, getReportDraft } from "../controllers/report.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect, requireFeature("cases.report"));

router.post("/draft", getReportDraft);
router.post("/export", exportClientReport);

export default router;
