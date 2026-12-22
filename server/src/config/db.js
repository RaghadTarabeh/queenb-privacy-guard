import mongoose from "mongoose";

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn("MONGO_URI is empty: running WITHOUT a database (scans will not be saved).");
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 5000 });
    console.log("Connected to MongoDB");
  } catch {
    console.warn("Database unavailable. Scans can continue without storage.");
  }
}

export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}
