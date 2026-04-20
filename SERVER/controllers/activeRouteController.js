import mongoose from "mongoose";
import { ActiveRoute } from "../models/activeRoute.js";
import { Driver } from "../models/driver.js";
import { Route } from "../models/route.js";
import { getSocket } from "../socket/socketServer.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const activeRoutePopulate = [
  { path: "bus", select: "busNumber" },
  { path: "driver", select: "name licenseNumber" },
  { path: "route", select: "routeName" },
];

const mapActiveRoute = (doc) => ({
  id: doc._id,
  bus: {
    id: doc.bus?._id || doc.bus,
    busNumber: doc.bus?.busNumber || null,
  },
  driver: {
    id: doc.driver?._id || doc.driver,
    name: doc.driver?.name || null,
    licenseNumber: doc.driver?.licenseNumber || null,
  },
  route: {
    id: doc.route?._id || doc.route,
    routeName: doc.route?.routeName || null,
  },
  isReversed: doc.isReversed,
  isActive: doc.isActive,
  startedAt: doc.startedAt,
  endedAt: doc.endedAt,
  currentLocation: doc.currentLocation,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const parseLocation = (payload) => {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const lat = Number(payload.lat);
  const lng = Number(payload.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat,
    lng,
    updatedAt: new Date(),
  };
};

const emitLocationUpdate = (activeRouteDoc) => {
  const io = getSocket();
  if (!io) {
    return;
  }

  const activeRouteId = String(activeRouteDoc._id);
  const location = activeRouteDoc.currentLocation || {};

  io.to(`active-route:${activeRouteId}`).emit("active-route:location", {
    activeRouteId,
    lat: location.lat ?? null,
    lng: location.lng ?? null,
    updatedAt: location.updatedAt ?? null,
  });
};

export const startActiveRoute = async (req, res, next) => {
  try {
    const { driverId, routeId, isReversed, initialLocation } = req.body;

    if (!driverId || !routeId) {
      return res.status(400).json({
        message: "driverId and routeId are required",
      });
    }

    if (!isValidId(driverId) || !isValidId(routeId)) {
      return res.status(400).json({
        message: "Invalid driverId or routeId",
      });
    }

    const driver = await Driver.findById(driverId).populate("bus", "busNumber");
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    if (!driver.bus) {
      return res.status(400).json({
        message: "Driver has no assigned bus",
      });
    }

    const route = await Route.findById(routeId).select("_id routeName");
    if (!route) {
      return res.status(404).json({ message: "Route not found" });
    }

    const location = initialLocation ? parseLocation(initialLocation) : null;
    if (initialLocation && !location) {
      return res.status(400).json({
        message: "initialLocation must include numeric lat and lng",
      });
    }

    const payload = {
      bus: driver.bus._id || driver.bus,
      driver: driver._id,
      route: route._id,
      isReversed: Boolean(isReversed),
      isActive: true,
    };

    if (location) {
      payload.currentLocation = location;
    }

    const created = await ActiveRoute.create(payload);
    const activeRoute = await ActiveRoute.findById(created._id).populate(
      activeRoutePopulate,
    );

    return res.status(201).json({
      message: "Active route started successfully",
      data: mapActiveRoute(activeRoute || created),
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.driver) {
        return res.status(409).json({
          message: "Driver already has an active route",
        });
      }
      if (error.keyPattern?.bus) {
        return res.status(409).json({
          message: "Bus is already in an active route",
        });
      }
    }
    return next(error);
  }
};

export const getActiveRoutes = async (req, res, next) => {
  try {
    const includeEnded = req.query.includeEnded === "true";
    const query = includeEnded ? {} : { isActive: true };

    const routes = await ActiveRoute.find(query)
      .populate(activeRoutePopulate)
      .sort({ startedAt: -1, createdAt: -1 });

    return res.status(200).json({
      count: routes.length,
      data: routes.map(mapActiveRoute),
    });
  } catch (error) {
    return next(error);
  }
};

export const getActiveRouteById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid active route id" });
    }

    const activeRoute =
      await ActiveRoute.findById(id).populate(activeRoutePopulate);
    if (!activeRoute) {
      return res.status(404).json({ message: "Active route not found" });
    }

    return res.status(200).json({
      data: mapActiveRoute(activeRoute),
    });
  } catch (error) {
    return next(error);
  }
};

export const updateLiveLocation = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid active route id" });
    }

    const location = parseLocation(req.body);
    if (!location) {
      return res.status(400).json({
        message: "Location update requires numeric lat and lng",
      });
    }

    const activeRoute = await ActiveRoute.findOneAndUpdate(
      { _id: id, isActive: true },
      { $set: { currentLocation: location } },
      { new: true, runValidators: true },
    ).populate(activeRoutePopulate);

    if (!activeRoute) {
      return res.status(404).json({
        message: "Active route not found or already ended",
      });
    }

    emitLocationUpdate(activeRoute);

    return res.status(200).json({
      message: "Live location updated",
      data: mapActiveRoute(activeRoute),
    });
  } catch (error) {
    return next(error);
  }
};

export const endActiveRoute = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid active route id" });
    }

    const hasLatLng =
      req.body && (req.body.lat !== undefined || req.body.lng !== undefined);

    const finalLocation = hasLatLng ? parseLocation(req.body) : null;
    if (hasLatLng && !finalLocation) {
      return res.status(400).json({
        message: "Final location requires numeric lat and lng",
      });
    }

    const updates = {
      isActive: false,
      endedAt: new Date(),
    };

    if (finalLocation) {
      updates.currentLocation = finalLocation;
    }

    const activeRoute = await ActiveRoute.findOneAndUpdate(
      { _id: id, isActive: true },
      { $set: updates },
      { new: true, runValidators: true },
    ).populate(activeRoutePopulate);

    if (!activeRoute) {
      return res.status(404).json({
        message: "Active route not found or already ended",
      });
    }

    return res.status(200).json({
      message: "Active route ended successfully",
      data: mapActiveRoute(activeRoute),
    });
  } catch (error) {
    return next(error);
  }
};
