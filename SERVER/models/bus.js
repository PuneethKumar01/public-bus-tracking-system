import mongoose from "mongoose";

const busSchema = new mongoose.Schema(
  {
    busNumber: {
      type: String,
      required: true,
      unique: true,
    },
  },
  { timestamps: true },
);

export const Bus = mongoose.models.Bus || mongoose.model("Bus", busSchema);
