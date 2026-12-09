import { asyncHandler } from "../utiles/asyncHandler.js";
import { apiResponse } from "../utiles/apiResponse.js";
import { enrichmentStatus } from "../utiles/enrichment/service.js";

// GET /api/enrichment/status (SOC roles): UI ko batata hai ke threat-intel configured hai ya nahi
export const getEnrichmentStatus = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new apiResponse(200, enrichmentStatus(), "Enrichment status fetched"));
});
