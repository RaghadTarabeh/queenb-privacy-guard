import mongoose from "mongoose";

// We save only the RESULT of a scan, never the image itself,
// and never the sensitive text (only its TYPE, like "phone").
const scanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // optional until we add login

    // Anonymous ID created by the extension on first use.
    // It lets each girl see ONLY her own history, without logging in.
    clientId: { type: String, required: true, index: true },

    riskLevel: { type: String, enum: ["safe", "low", "medium", "high"], required: true },

    // Types only, e.g. ["phone", "gps", "phone"]. Never the phone number itself.
    findingTypes: [{ type: String }],
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

// Makes "my scans, newest first" fast.
scanSchema.index({ clientId: 1, createdAt: -1 });

export default mongoose.model("Scan", scanSchema);
