import { Router } from "express";
import { requireClientId } from "../middleware/clientId.js";
import {
  listHistory,
  getStats,
  deleteOne,
  deleteAll,
} from "../controllers/historyController.js";

const router = Router();

// History is private: browsers and proxies must not keep a copy.
// This runs first, so error answers (a bad ID, a database problem) are covered too.
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// Results only, never images. Each girl sees ONLY her own scans.
router.use(requireClientId);
router.get("/", listHistory);       // list + filters + pages
router.get("/stats", getStats);     // numbers for the top of the history page
router.delete("/:id", deleteOne);   // delete one scan
router.delete("/", deleteAll);      // delete all her history

export default router;
