import mongoose from "mongoose";

const translationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    explanation: {
      type: String,
      required: true,
      trim: true,
    },

    recommendation: {
      type: String,
      required: true,
      trim: true,
    },

    prevention: {
      type: String,
      required: true,
      trim: true,
    },

   status: {
  type: String,
  enum: [
    "pending",
    "ai_verified",
    "approved",
    "rejected",
  ],
  default: "pending",
},

verifiedAt: {
  type: Date,
  default: null,
},

verificationNotes: {
  type: String,
  default: "",
},
  },
  { _id: false }
);

const advisorTipSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    translations: {
      en: {
        type: translationSchema,
        required: true,
      },

      he: {
        type: translationSchema,
      },

      ar: {
        type: translationSchema,
      },
    },

    source: {
      type: String,
      enum: ["ai", "static"],
      required: true,
    },

    version: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  "AdvisorTip",
  advisorTipSchema
);