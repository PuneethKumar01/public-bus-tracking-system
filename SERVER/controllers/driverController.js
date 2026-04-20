import mongoose from "mongoose";
import { Bus } from "../models/bus.js";
import { Driver } from "../models/driver.js";

const mapDriverResponse = (driverDoc) => ({
  id: driverDoc._id,
  name: driverDoc.name,
  licenseNumber: driverDoc.licenseNumber,
  busNumber: driverDoc.bus?.busNumber || null,
  createdAt: driverDoc.createdAt,
  updatedAt: driverDoc.updatedAt,
});

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const removeBusIfUnassigned = async (busId) => {
  if (!busId) {
    return;
  }

  const isStillAssigned = await Driver.exists({ bus: busId });
  if (!isStillAssigned) {
    await Bus.findByIdAndDelete(busId);
  }
};

export const createDriver = async (req, res, next) => {
  try {
    const { name, licenseNumber, password, busNumber } = req.body;

    if (!name || !licenseNumber || !password) {
      return res.status(400).json({
        message: "name, licenseNumber and password are required",
      });
    }

    const payload = { name, licenseNumber, password };

    if (busNumber !== undefined && busNumber !== null && busNumber !== "") {
      let bus = await Bus.findOne({ busNumber });

      if (!bus) {
        try {
          bus = await Bus.create({ busNumber });
        } catch (busCreateError) {
          if (busCreateError.code === 11000) {
            bus = await Bus.findOne({ busNumber });
          } else {
            throw busCreateError;
          }
        }
      }

      if (!bus) {
        return res.status(500).json({
          message: "Failed to resolve bus for the provided busNumber",
        });
      }

      // Transfer this bus from any previous driver to the new driver.
      await Driver.updateMany({ bus: bus._id }, { $set: { bus: null } });

      payload.bus = bus._id;
    }

    const newDriver = await Driver.create(payload);
    const populatedDriver = await Driver.findById(newDriver._id).populate(
      "bus",
      "busNumber",
    );

    return res.status(201).json({
      message: "Driver created successfully",
      data: mapDriverResponse(populatedDriver || newDriver),
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.bus) {
        return res.status(409).json({
          message: "Bus reassignment conflict, please retry",
        });
      }
      return res.status(409).json({
        message: "licenseNumber already exists",
      });
    }
    return next(error);
  }
};

export const loginDriver = async (req, res, next) => {
  try {
    const { licenseNumber, password } = req.body;

    if (!licenseNumber || !password) {
      return res.status(400).json({
        message: "licenseNumber and password are required",
      });
    }

    const driver = await Driver.findOne({
      licenseNumber: String(licenseNumber).trim(),
    }).populate("bus", "busNumber");

    if (!driver || driver.password !== password) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    return res.status(200).json({
      message: "Login successful",
      data: mapDriverResponse(driver),
    });
  } catch (error) {
    return next(error);
  }
};

export const getAllDrivers = async (req, res, next) => {
  try {
    const drivers = await Driver.find()
      .populate("bus", "busNumber")
      .sort({ createdAt: -1 });
    return res.status(200).json({
      count: drivers.length,
      data: drivers.map(mapDriverResponse),
    });
  } catch (error) {
    return next(error);
  }
};

export const getDriverById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid driver id" });
    }

    const driver = await Driver.findById(id).populate("bus", "busNumber");

    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    return res.status(200).json({ data: mapDriverResponse(driver) });
  } catch (error) {
    return next(error);
  }
};

export const updateDriverById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid driver id" });
    }

    const existingDriver = await Driver.findById(id).select("bus");

    if (!existingDriver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.licenseNumber !== undefined) {
      updates.licenseNumber = req.body.licenseNumber;
    }
    if (req.body.password !== undefined) updates.password = req.body.password;
    if (req.body.busNumber !== undefined) {
      if (req.body.busNumber === null || req.body.busNumber === "") {
        updates.bus = null;
      } else {
        let bus = await Bus.findOne({ busNumber: req.body.busNumber });

        if (!bus) {
          try {
            bus = await Bus.create({ busNumber: req.body.busNumber });
          } catch (busCreateError) {
            if (busCreateError.code === 11000) {
              bus = await Bus.findOne({ busNumber: req.body.busNumber });
            } else {
              throw busCreateError;
            }
          }
        }

        if (!bus) {
          return res.status(500).json({
            message: "Failed to resolve bus for the provided busNumber",
          });
        }

        // Transfer this bus from any previous driver to the current driver.
        await Driver.updateMany(
          {
            bus: bus._id,
            _id: { $ne: id },
          },
          { $set: { bus: null } },
        );

        updates.bus = bus._id;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "Provide at least one field to update",
      });
    }

    const updatedDriver = await Driver.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).populate("bus", "busNumber");

    if (!updatedDriver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    const previousBusId = existingDriver.bus
      ? String(existingDriver.bus)
      : null;
    const nextBusId = updatedDriver.bus
      ? String(updatedDriver.bus._id || updatedDriver.bus)
      : null;

    if (previousBusId && previousBusId !== nextBusId) {
      await removeBusIfUnassigned(existingDriver.bus);
    }

    return res.status(200).json({
      message: "Driver updated successfully",
      data: mapDriverResponse(updatedDriver),
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.bus) {
        return res.status(409).json({
          message: "Bus reassignment conflict, please retry",
        });
      }
      return res.status(409).json({
        message: "licenseNumber already exists",
      });
    }
    return next(error);
  }
};

export const deleteDriverById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid driver id" });
    }

    const deletedDriver = await Driver.findByIdAndDelete(id);

    if (!deletedDriver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    await removeBusIfUnassigned(deletedDriver.bus);

    return res.status(200).json({
      message: "Driver deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};
