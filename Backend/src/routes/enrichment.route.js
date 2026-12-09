import { Router } from "express";
import { getEnrichmentStatus } from "../controllers/enrichment.controller.js";
import { protect } from "../middlewears/userAuth.middlewear.js";
import { requireFeature } from "../utiles/permissions.js";

const router = Router();

router.use(protect, requireFeature("threatIntel.view"));
router.get("/status", getEnrichmentStatus);

export default router;
