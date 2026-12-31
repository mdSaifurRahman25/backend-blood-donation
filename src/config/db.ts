import mongoose from "mongoose";
import { env } from "./env.js";

const READY_STATE_LABELS: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let connectionPromise: Promise<typeof mongoose> | null = null;
let listenersAttached = false;

/**
 * Returns the current Mongoose connection state as a human-readable label.
 */
export function getDatabaseStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? "unknown";
}

/**
 * Connects to MongoDB via Mongoose with connection reuse for serverless runtimes.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (!env.mongoUri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.connection.on("disconnected", () => {
      connectionPromise = null;
      console.warn("MongoDB disconnected");
    });

    mongoose.connection.on("error", (err) => {
      connectionPromise = null;
      console.error("MongoDB connection error:", err);
    });
  }

  if (!connectionPromise) {
    const connectOptions: mongoose.ConnectOptions =
      env.mongoUri.startsWith("mongodb://") &&
      !env.mongoUri.includes("authSource=")
        ? { authSource: "admin" }
        : {};

    connectionPromise = mongoose
      .connect(env.mongoUri, connectOptions)
      .then((conn) => {
        console.log(
          `MongoDB connected: ${conn.connection.host}/${conn.connection.name}`
        );
        return conn;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
}
