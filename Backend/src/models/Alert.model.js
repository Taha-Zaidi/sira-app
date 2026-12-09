import mongoose, {Schema} from "mongoose";

const AlertSchema = new Schema(
  {
    wazuhAlertId: { type: String, unique: true, sparse: true },
    agentId: { type: String, required: true },
    agentName: { type: String, required: true },
    ruleId: { type: String, required: true },
    ruleLevel: { type: Number, required: true },
    ruleDescription: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    rawAlert: { type: Object, required: true },
    // Is alert se jura ticket (grouping mein ek ticket ke bohat se alerts ho sakte hain)
    ticketRef: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", default: null, index: true },
    // "wazuh" = Wazuh ke apne detections; "threat_intel" = VirusTotal/AbuseIPDB/MISP... integrations ke alerts.
    // Purane alerts mein yeh field nahi hota -> unhein wazuh hi samjha jata hai.
    source: { type: String, enum: ["wazuh", "threat_intel"], default: "wazuh", index: true },
    intelProvider: { type: String, default: null }, // jaise "virustotal"
  },
  { timestamps: true }
);

const Alert = mongoose.model("Alert", AlertSchema);
 export default Alert;