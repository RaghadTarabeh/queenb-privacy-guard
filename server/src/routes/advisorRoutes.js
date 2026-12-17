import { Router } from "express";
import { explainFindings } from "../controllers/advisorController.js";

const router = Router();

router.post("/explain", explainFindings);

export default router;