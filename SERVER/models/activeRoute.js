import mongoose from "mongoose";
import "./bus.js";
import "./driver.js";
import "./route.js";

const activeRouteSchema = new mongoose.Schema(
  {
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bus",
      required: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Driver",
      required: true,
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Route",
      required: true,
    },
    isReversed: {
      type: Boolean,
      default: false,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: Date,
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    currentLocation: {
      lat: Number,
      lng: Number,
      updatedAt: Date,
    },
  },
  { timestamps: true },
);

activeRouteSchema.index(
  { driver: 1, isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } },
);

activeRouteSchema.index(
  { bus: 1, isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } },
);

export const ActiveRoute =
  mongoose.models.ActiveRoute ||
  mongoose.model("ActiveRoute", activeRouteSchema);
