import { Router } from "express";
import { upload } from "../middleware/upload.js";
import { createScan, getScanHistory } from "../controllers/scanController.js";

const router = Router();

// POST /api/scans      -> send an image, get back the analysis
router.post("/", upload.single("image"), createScan);

// GET  /api/scans      -> history of previous scans (results only, never images)
router.get("/", getScanHistory);

export default router;
