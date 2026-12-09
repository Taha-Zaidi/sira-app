import mongoose, { Schema } from "mongoose";

// Domain / URL / file-hash ki VirusTotal reputation ka cache (IPs ka cache ipIntel.model.js mein hai).
const IndicatorIntelSchema = new Schema(
  {
    type: { type: String, enum: ["domain", "url", "hash"], required: true },
    value: { type: String, required: true },
    verdict: { type: String, enum: ["malicious", "suspicious", "clean", "unknown"], required: true },
    virustotal: { type: Schema.Types.Mixed, default: null },
    providerErrors: { type: Schema.Types.Mixed, default: {} },
    checkedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
IndicatorIntelSchema.index({ type: 1, value: 1 }, { unique: true });

export default mongoose.model("IndicatorIntel", IndicatorIntelSchema);
