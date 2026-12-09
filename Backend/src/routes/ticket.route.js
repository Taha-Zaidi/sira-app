import { Router } from "express";
import {
  createTicket,
  getTickets,
  getTicketById,
  getTicketMeta,
  assignTicket,
  updateTicketStatus,
  updateTicketDetails,
  updateTicketStage,
  bulkUpdateStatus,
  exportTickets,
  addTicketComment,
  getTicketAlerts,
  enrichTicket,
} from "../controllers/ticket.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect);

// Static paths pehle, warna "/:id" unhein ID samajh leta hai
router.get("/meta", getTicketMeta);
router.get("/export", requireFeature("cases.export"), exportTickets);
router.patch("/bulk/status", requireFeature("cases.assign"), bulkUpdateStatus);

router.post("/", requireFeature("cases.create"), createTicket);
router.get("/", requireFeature("cases.view"), getTickets);
router.get("/:id", requireFeature("cases.view"), getTicketById);
router.patch("/:id", requireFeature("cases.edit"), updateTicketDetails);
router.post("/:id/comments", requireFeature("cases.comment"), addTicketComment);

router.get("/:id/alerts", requireFeature("alerts.view"), getTicketAlerts);
router.post("/:id/enrich", requireFeature("threatIntel.view"), enrichTicket);
router.patch("/:id/assign", requireFeature("cases.assign"), assignTicket);
router.patch("/:id/status", requireFeature("cases.edit"), updateTicketStatus);
router.patch("/:id/stage", requireFeature("cases.edit"), updateTicketStage);

export default router;
