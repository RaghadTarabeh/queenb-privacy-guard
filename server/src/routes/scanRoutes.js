import { Router } from "express";
import { upload } from "../middleware/upload.js";
import { readClientId, requireClientId } from "../middleware/clientId.js";
import {
  createScan,
  getScanHistory,
  getScanStats,
  getScan,
  deleteScan,
  deleteAllScans,
} from "../controllers/scanController.js";

const router = Router();

// POST   /api/scans        -> send an image, get back the analysis
//                             (saved to history only if X-Client-Id + X-Save-History: true)
router.post("/", readClientId, upload.single("image"), createScan);

// History: results only, never images. Each girl sees ONLY her own scans (X-Client-Id header).
// "/stats" must come before "/:id", or Express would treat "stats" as an id.
router.get("/", requireClientId, getScanHistory);         // list + filters + pages
router.get("/stats", requireClientId, getScanStats);      // numbers for the history page
router.get("/:id", requireClientId, getScan);             // one scan
router.delete("/:id", requireClientId, deleteScan);       // delete one scan
router.delete("/", requireClientId, deleteAllScans);      // delete all her history

export default router;
