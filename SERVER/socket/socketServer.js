import mongoose from "mongoose";
import { Server } from "socket.io";

let ioInstance = null;

const isValidObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(
    typeof value === "string" ? value.trim() : "",
  );

export const initSocket = (httpServer) => {
  if (ioInstance) {
    return ioInstance;
  }

  ioInstance = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    },
  });

  ioInstance.on("connection", (socket) => {
    console.log(`[socket] connected: ${socket.id}`);

    socket.on("active-route:subscribe", (payload) => {
      const activeRouteId = payload?.activeRouteId;
      if (!isValidObjectId(activeRouteId)) {
        return;
      }

      socket.join(`active-route:${activeRouteId}`);
    });

    socket.on("active-route:unsubscribe", (payload) => {
      const activeRouteId = payload?.activeRouteId;
      if (!isValidObjectId(activeRouteId)) {
        return;
      }

      socket.leave(`active-route:${activeRouteId}`);
    });

    socket.on("disconnect", (reason) => {
      console.log(`[socket] disconnected: ${socket.id}, reason: ${reason}`);
    });
  });

  return ioInstance;
};

export const getSocket = () => ioInstance;
