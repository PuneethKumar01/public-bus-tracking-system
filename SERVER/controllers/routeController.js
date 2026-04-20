import mongoose from "mongoose";
import { ActiveRoute } from "../models/activeRoute.js";
import { Driver } from "../models/driver.js";
import { Route } from "../models/route.js";

const mapCreatorResponse = (creator) => {
  if (!creator) {
    return null;
  }

  if (creator._id) {
    return {
      id: creator._id,
      name: creator.name,
      licenseNumber: creator.licenseNumber,
    };
  }

  return {
    id: creator,
  };
};

const mapRouteResponse = (routeDoc) => ({
  id: routeDoc._id,
  routeName: routeDoc.routeName,
  createdBy: mapCreatorResponse(routeDoc.createdBy),
  stops: routeDoc.stops,
  createdAt: routeDoc.createdAt,
  updatedAt: routeDoc.updatedAt,
});

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const normalizeStops = (stops) => {
  if (!Array.isArray(stops) || stops.length === 0) {
    return null;
  }

  const normalized = stops.map((stop, index) => {
    const stopName =
      typeof stop === "string"
        ? stop.trim()
        : typeof stop?.name === "string"
          ? stop.name.trim()
          : "";

    return {
      name: stopName,
      order: index + 1,
    };
  });

  const isInvalid = normalized.some((stop) => !stop.name);

  if (isInvalid) {
    return null;
  }

  return normalized;
};

export const createRoute = async (req, res, next) => {
  try {
    const routeName =
      typeof req.body.routeName === "string" ? req.body.routeName.trim() : "";
    const normalizedStops = normalizeStops(req.body.stops);

    const rawDriverId = req.body.driverId;
    const driverId =
      typeof rawDriverId === "string" ? rawDriverId.trim() : rawDriverId;

    if (!routeName || !normalizedStops) {
      return res.status(400).json({
        message: "routeName and a non-empty stops array are required",
      });
    }

    const payload = {
      routeName,
      stops: normalizedStops,
    };

    if (driverId !== undefined && driverId !== null && driverId !== "") {
      if (!isValidId(driverId)) {
        return res.status(400).json({
          message: "Invalid driver id",
        });
      }

      const driverExists = await Driver.exists({ _id: driverId });
      if (!driverExists) {
        return res.status(404).json({
          message: "Driver not found",
        });
      }

      payload.createdBy = driverId;
    }

    const newRoute = await Route.create(payload);
    const populatedRoute = await Route.findById(newRoute._id).populate(
      "createdBy",
      "name licenseNumber",
    );

    return res.status(201).json({
      message: "Route created successfully",
      data: mapRouteResponse(populatedRoute || newRoute),
    });
  } catch (error) {
    return next(error);
  }
};

export const getAllRoutes = async (req, res, next) => {
  try {
    const routes = await Route.find()
      .populate("createdBy", "name licenseNumber")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      count: routes.length,
      data: routes.map(mapRouteResponse),
    });
  } catch (error) {
    return next(error);
  }
};

export const getRouteById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid route id" });
    }

    const route = await Route.findById(id).populate(
      "createdBy",
      "name licenseNumber",
    );

    if (!route) {
      return res.status(404).json({ message: "Route not found" });
    }

    return res.status(200).json({ data: mapRouteResponse(route) });
  } catch (error) {
    return next(error);
  }
};

export const updateRouteById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid route id" });
    }

    const updates = {};

    if (req.body.routeName !== undefined) {
      const routeName =
        typeof req.body.routeName === "string" ? req.body.routeName.trim() : "";

      if (!routeName) {
        return res.status(400).json({
          message: "routeName cannot be empty",
        });
      }

      updates.routeName = routeName;
    }

    if (req.body.stops !== undefined) {
      const normalizedStops = normalizeStops(req.body.stops);

      if (!normalizedStops) {
        return res.status(400).json({
          message: "stops must be a non-empty array of stop names",
        });
      }

      updates.stops = normalizedStops;
    }

    if (req.body.driverId !== undefined) {
      if (req.body.driverId === null || req.body.driverId === "") {
        updates.createdBy = null;
      } else {
        const driverId =
          typeof req.body.driverId === "string"
            ? req.body.driverId.trim()
            : req.body.driverId;

        if (!isValidId(driverId)) {
          return res.status(400).json({
            message: "Invalid driver id",
          });
        }

        const driverExists = await Driver.exists({ _id: driverId });
        if (!driverExists) {
          return res.status(404).json({
            message: "Driver not found",
          });
        }

        updates.createdBy = driverId;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "Provide at least one field to update",
      });
    }

    const updatedRoute = await Route.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).populate("createdBy", "name licenseNumber");

    if (!updatedRoute) {
      return res.status(404).json({ message: "Route not found" });
    }

    return res.status(200).json({
      message: "Route updated successfully",
      data: mapRouteResponse(updatedRoute),
    });
  } catch (error) {
    return next(error);
  }
};

export const getRoutesCreatedByDriver = async (req, res, next) => {
  try {
    const { driverId } = req.params;

    if (!isValidId(driverId)) {
      return res.status(400).json({ message: "Invalid driver id" });
    }

    const driver = await Driver.findById(driverId).select(
      "_id name licenseNumber",
    );

    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    const routes = await Route.find({ createdBy: driverId })
      .populate("createdBy", "name licenseNumber")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      driver: {
        id: driver._id,
        name: driver.name,
        licenseNumber: driver.licenseNumber,
      },
      count: routes.length,
      data: routes.map(mapRouteResponse),
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteRouteById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid route id" });
    }

    const route = await Route.findById(id);

    if (!route) {
      return res.status(404).json({ message: "Route not found" });
    }

    const activeUsage = await ActiveRoute.findOne({
      route: id,
      isActive: true,
    }).select("_id");

    if (activeUsage) {
      return res.status(409).json({
        message: "Cannot delete route while it is active",
      });
    }

    await Route.findByIdAndDelete(id);

    return res.status(200).json({
      message: "Route deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};
