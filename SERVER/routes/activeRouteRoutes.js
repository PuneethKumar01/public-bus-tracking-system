import { Router } from "express";
import {
  endActiveRoute,
  getActiveRouteById,
  getActiveRoutes,
  startActiveRoute,
  updateLiveLocation,
} from "../controllers/activeRouteController.js";

const router = Router();

router.post("/start", startActiveRoute);
router.get("/", getActiveRoutes);
router.get("/:id", getActiveRouteById);
router.patch("/:id/location", updateLiveLocation);
router.patch("/:id/end", endActiveRoute);

export default router;
