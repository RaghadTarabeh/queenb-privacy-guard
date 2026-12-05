import mongoose from "mongoose";

let connected = false;

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn("MONGO_URI is empty: running WITHOUT a database (scans will not be saved).");
    return;
  }
  try {
    await mongoose.connect(uri);
    connected = true;
    console.log("Connected to MongoDB");
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
  }
}

export function isDBConnected() {
  return connected;
}
