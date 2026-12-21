import mongoose from "mongoose";

const MAX_FIELD_LENGTH = 2000;

const translationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: MAX_FIELD_LENGTH,
    },

    explanation: {
      type: String,
      required: true,
      trim: true,
      maxlength: MAX_FIELD_LENGTH,
    },

    recommendation: {
      type: String,
      required: true,
      trim: true,
      maxlength: MAX_FIELD_LENGTH,
    },

    prevention: {
      type: String,
      required: true,
      trim: true,
      maxlength: MAX_FIELD_LENGTH,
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
      maxlength: MAX_FIELD_LENGTH,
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