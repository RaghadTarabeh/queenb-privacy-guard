import mongoose from "mongoose";

// Not used yet. Ready for when we add sign-up / preferences.
const userSchema = new mongoose.Schema(
  {
    nickname: { type: String, required: true, trim: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    preferences: {
      language: { type: String, enum: ["he", "ar", "en"], default: "he" },
      autoBlur: { type: Boolean, default: true },          // blur high-risk areas automatically
      saveHistory: { type: Boolean, default: false },      // privacy first: off by default
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);
