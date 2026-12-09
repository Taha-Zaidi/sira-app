import mongoose, { Schema } from "mongoose";
import { EDITABLE_ROLES } from "../constant/features.js";

// Ek hi document (key "access") — role-wise feature permissions.
//
//   roleDefaults: { SOCLead: { "cases.assign": true, ... }, ... }  -> sirf tab jab default se hataya gaya ho
//
// Koi field na ho = catalog (constant/features.js) ka default. Is liye DB
// khali ho to bhi app pehle jaisi chalti hai.
const RoleDefaultsSchema = new Schema(
  Object.fromEntries(EDITABLE_ROLES.map((role) => [role, { type: Schema.Types.Mixed, default: {} }])),
  { _id: false }
);

const PermissionSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "access" },
    roleDefaults: { type: RoleDefaultsSchema, default: () => ({}) },
    updatedBy: {
      id: { type: String },
      name: { type: String },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Permission", PermissionSchema);
