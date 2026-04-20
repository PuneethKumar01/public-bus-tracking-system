import { Router } from "express";
import {
  createBus,
  deleteBusById,
  getAllBuses,
  getBusById,
  updateBusById,
} from "../controllers/busController.js";

const router = Router();

router.post("/", createBus);
router.get("/", getAllBuses);
router.get("/:id", getBusById);
router.put("/:id", updateBusById);
router.delete("/:id", deleteBusById);

export default router;
