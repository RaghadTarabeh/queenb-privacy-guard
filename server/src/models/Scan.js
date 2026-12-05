import mongoose from "mongoose";

// We save only the RESULT of a scan, never the image itself.
const scanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // optional until we add login
    riskLevel: { type: String, enum: ["safe", "low", "medium", "high"], required: true },
    findingTypes: [{ type: String }],
  },
  { timestamps: true }
);

export default mongoose.model("Scan", scanSchema);
