import mongoose from "mongoose";
import bcrypt from "bcrypt";

export const ROLES = Object.freeze({
  SUPER_ADMIN: "SuperAdmin",
  SOC_LEAD: "SOCLead",
  SOC_ANALYST: "SOCAnalyst",
  EMPLOYEE: "Employee",
});

const DB_ROLES = Object.freeze([
  ROLES.SOC_LEAD,
  ROLES.SOC_ANALYST,
  ROLES.EMPLOYEE,
]);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: DB_ROLES,
      default: ROLES.EMPLOYEE,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.Mixed, // ObjectId ya "env-superadmin"
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model("User", userSchema);
export default User;