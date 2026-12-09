import mongoose, { Schema } from "mongoose";

// Public IPs ka reputation cache (AbuseIPDB + VirusTotal). Private IPs yahan kabhi save nahi hote.
const IpIntelSchema = new Schema(
  {
    ip: { type: String, required: true, unique: true },
    verdict: {
      type: String,
      enum: ["malicious", "suspicious", "clean", "unknown"],
      required: true,
    },
    abuseipdb: { type: Schema.Types.Mixed, default: null },
    virustotal: { type: Schema.Types.Mixed, default: null },
    // NOTE: "errors" naam Mongoose mein reserved hai (validation errors), isliye providerErrors
    providerErrors: { type: Schema.Types.Mixed, default: {} }, // { abuseipdb: 'rate_limited' | null, ... }
    checkedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const IpIntel = mongoose.model("IpIntel", IpIntelSchema);
export default IpIntel;
