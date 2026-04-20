import mongoose from "mongoose";

const routeSchema = new mongoose.Schema(
  {
    routeName: {
      type: String,
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Driver",
    },
    stops: [
      {
        name: {
          type: String,
          required: true,
        },
        order: {
          type: Number,
          required: true,
        },
      },
    ],
  },
  { timestamps: true },
);

routeSchema.index({ createdBy: 1 });

export const Route =
  mongoose.models.Route || mongoose.model("Route", routeSchema);
