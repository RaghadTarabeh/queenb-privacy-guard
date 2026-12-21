import { Router } from "express";
import { upload } from "../middleware/upload.js";
import { createScan, getScanHistory } from "../controllers/scanController.js";

const router = Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// POST /api/scans      -> send an image, get back the analysis
const receiveImage = upload.single("image");
router.post("/", (req, res, next) => {
  receiveImage(req, res, error => {
    // Busboy reports malformed multipart bodies as plain errors.
    if (error && /^(?:Multipart: Boundary not found|Malformed content type|Malformed part header|Unexpected end of (?:form|file))$/.test(error.message)) {
      error.status = 400;
    }
    next(error);
  });
}, createScan);

// GET  /api/scans      -> history of previous scans (results only, never images)
router.get("/", getScanHistory);

export default router;
