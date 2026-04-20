import mongoose from "mongoose";
import { ActiveRoute } from "../models/activeRoute.js";
import { Bus } from "../models/bus.js";
import { Driver } from "../models/driver.js";

const mapBusResponse = (busDoc) => ({
  id: busDoc._id,
  busNumber: busDoc.busNumber,
  createdAt: busDoc.createdAt,
  updatedAt: busDoc.updatedAt,
});

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

export const createBus = async (req, res, next) => {
  try {
    const { busNumber } = req.body;
    const normalizedBusNumber =
      typeof busNumber === "string" ? busNumber.trim() : "";

    if (!normalizedBusNumber) {
      return res.status(400).json({
        message: "busNumber is required",
      });
    }

    const newBus = await Bus.create({ busNumber: normalizedBusNumber });

    return res.status(201).json({
      message: "Bus created successfully",
      data: mapBusResponse(newBus),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "busNumber already exists",
      });
    }
    return next(error);
  }
};

export const getAllBuses = async (req, res, next) => {
  try {
    const buses = await Bus.find().sort({ createdAt: -1 });
    return res.status(200).json({
      count: buses.length,
      data: buses.map(mapBusResponse),
    });
  } catch (error) {
    return next(error);
  }
};

export const getBusById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid bus id" });
    }

    const bus = await Bus.findById(id);

    if (!bus) {
      return res.status(404).json({ message: "Bus not found" });
    }

    return res.status(200).json({ data: mapBusResponse(bus) });
  } catch (error) {
    return next(error);
  }
};

export const updateBusById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid bus id" });
    }

    const updates = {};
    if (req.body.busNumber !== undefined) {
      const normalizedBusNumber =
        typeof req.body.busNumber === "string" ? req.body.busNumber.trim() : "";

      if (!normalizedBusNumber) {
        return res.status(400).json({
          message: "busNumber cannot be empty",
        });
      }

      updates.busNumber = normalizedBusNumber;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "Provide at least one field to update",
      });
    }

    const updatedBus = await Bus.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!updatedBus) {
      return res.status(404).json({ message: "Bus not found" });
    }

    return res.status(200).json({
      message: "Bus updated successfully",
      data: mapBusResponse(updatedBus),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "busNumber already exists",
      });
    }
    return next(error);
  }
};

export const deleteBusById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid bus id" });
    }

    const bus = await Bus.findById(id);

    if (!bus) {
      return res.status(404).json({ message: "Bus not found" });
    }

    const assignedDriver = await Driver.findOne({ bus: id }).select("_id");
    if (assignedDriver) {
      return res.status(409).json({
        message: "Cannot delete bus while assigned to a driver",
      });
    }

    const activeUsage = await ActiveRoute.findOne({
      bus: id,
      isActive: true,
    }).select("_id");
    if (activeUsage) {
      return res.status(409).json({
        message: "Cannot delete bus while it has an active route",
      });
    }

    const deletedBus = await Bus.findByIdAndDelete(id);

    if (!deletedBus) {
      return res.status(404).json({ message: "Bus not found" });
    }

    return res.status(200).json({
      message: "Bus deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};
