import { Router } from "express";
import {
  getAlerts,
  getAlertById,
  createTicketFromAlert,
  exportAlerts,
  createTicketFromAlerts,
  exportAlert,
} from "../controllers/alert.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect, requireFeature("alerts.view"));

router.get("/", getAlerts);
router.get("/export", exportAlerts);
router.post("/create-ticket", requireFeature("cases.create"), createTicketFromAlerts);
router.get("/:id", getAlertById);
router.get("/:id/export", exportAlert);
router.post("/:id/create-ticket", requireFeature("cases.create"), createTicketFromAlert);

export default router;
