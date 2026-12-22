import mongoose from "mongoose";

const findingTypes = [
  "gps", "device", "id_card", "phone", "id_number", "credit_card",
  "email", "social_handle", "boarding_pass", "qr_code", "barcode",
  "passport", "document", "house_number", "street_sign", "package_label",
  "landmark", "address", "license_plate", "school", "screen", "face",
  "person", "other",
];

const settingsSchema = new mongoose.Schema(
  {
    clientId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    defaultLevel: {
      type: String,
      enum: ["light", "strong", "solid"],
      required: true,
      default: "solid",
    },
    skipTypes: [{
      type: String,
      enum: findingTypes,
    }],
  },
  { timestamps: true }
);

export default mongoose.model("Settings", settingsSchema);
