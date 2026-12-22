
import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import scanRoutes from "./routes/scanRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { isVisionEnabled } from "./services/visionService.js";
import advisorRoutes from "./routes/advisorRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import historyRoutes from "./routes/historyRoutes.js";
import { readHistoryOwner } from "./middleware/clientId.js";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: [process.env.CLIENT_URL || "http://localhost:5173", /^chrome-extension:\/\//],
  })
);

app.use(express.json());

// Health check: open http://localhost:5000/api/health to see that the server is alive.
// visionAvailable tells the app whether to offer the online AI check (true/false only, no secrets).
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", visionAvailable: isVisionEnabled() });
});

app.use("/api/scans", readHistoryOwner, scanRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/advisor", advisorRoutes);
app.use("/api/settings", settingsRoutes);

// Must be last: catches every error from the routes above
app.use(errorHandler);

await connectDB();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
