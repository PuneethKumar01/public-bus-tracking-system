import { Router } from "express";
import {
  createRoute,
  deleteRouteById,
  getAllRoutes,
  getRoutesCreatedByDriver,
  getRouteById,
  updateRouteById,
} from "../controllers/routeController.js";

const router = Router();

router.post("/", createRoute);
router.get("/", getAllRoutes);
router.get("/created-by/:driverId", getRoutesCreatedByDriver);
router.get("/:id", getRouteById);
router.put("/:id", updateRouteById);
router.delete("/:id", deleteRouteById);

export default router;
