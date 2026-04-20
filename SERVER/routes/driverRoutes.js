import { Router } from "express";
import {
  createDriver,
  deleteDriverById,
  getAllDrivers,
  getDriverById,
  loginDriver,
  updateDriverById,
} from "../controllers/driverController.js";

const router = Router();

router.post("/", createDriver);
router.post("/login", loginDriver);
router.get("/", getAllDrivers);
router.get("/:id", getDriverById);
router.put("/:id", updateDriverById);
router.delete("/:id", deleteDriverById);

export default router;
