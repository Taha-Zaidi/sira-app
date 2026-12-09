import { Router } from "express";
import { getStatus, lookup, createIntelTicket } from "../controllers/threatIntel.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect, requireFeature("threatIntel.view"));

router.get("/status", getStatus);
router.post("/lookup", lookup);
router.post("/tickets", requireFeature("cases.create"), createIntelTicket);

export default router;
