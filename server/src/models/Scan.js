import mongoose from "mongoose";

// We save only the RESULT of a scan, never the image itself.
const scanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // optional until we add login

    // Anonymous ID, saved only when she turned history ON. It lets her see
    // and delete ONLY her own scans, without logging in.
    clientId: { type: String },

    riskLevel: { type: String, enum: ["safe", "low", "medium", "high"], required: true },
    findingTypes: [{ type: String }],
  },
  { timestamps: true }
);

// Makes "my scans, newest first" fast.
scanSchema.index({ clientId: 1, createdAt: -1 });

export default mongoose.model("Scan", scanSchema);
