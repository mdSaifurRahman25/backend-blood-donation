import mongoose from "mongoose";
import { env } from "./env.js";

const READY_STATE_LABELS: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

/**
 * Returns the current Mongoose connection state as a human-readable label.
 */
export function getDatabaseStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? "unknown";
}

/**
 * Connects to MongoDB via Mongoose and attaches lifecycle listeners.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (!env.mongoUri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });

  mongoose.connection.on("error", (err) => {
    console.error("MongoDB connection error:", err);
  });

  const conn = await mongoose.connect(env.mongoUri);
  console.log(
    `MongoDB connected: ${conn.connection.host}/${conn.connection.name}`
  );
  return conn;
}
