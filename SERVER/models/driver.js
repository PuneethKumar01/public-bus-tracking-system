import mongoose from "mongoose";

const driverSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    licenseNumber: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bus",
    },
  },
  { timestamps: true },
);

driverSchema.index(
  { bus: 1 },
  { unique: true, partialFilterExpression: { bus: { $type: "objectId" } } },
);

export const Driver =
  mongoose.models.Driver || mongoose.model("Driver", driverSchema);
