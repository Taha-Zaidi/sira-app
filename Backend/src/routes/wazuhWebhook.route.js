import express from "express";
import { handleWazuhWebhook } from "../controllers/wazuhWebhook.controller.js";

const router = express.Router();

router.post("/wazuh", handleWazuhWebhook);

export default router;