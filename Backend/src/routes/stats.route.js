import { Router } from "express";
import {
  getThreatStats,
  getReportSummary,
  getOverviewStats,
  getDashboardStats,
  getMonthlyTrend,
  exportReportSummary,
} from "../controllers/stats.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect);

// Dashboard ke numbers aur charts
router.get("/overview", requireFeature("dashboard.view"), getOverviewStats);
router.get("/dashboard", requireFeature("dashboard.view"), getDashboardStats);
router.get("/monthly", requireFeature("dashboard.view"), getMonthlyTrend);
router.get("/threats", requireFeature("threatIntel.view"), getThreatStats);

// Reports page
router.get("/report", requireFeature("reports.view"), getReportSummary);
router.get("/report/export", requireFeature("reports.view"), exportReportSummary);

export default router;
