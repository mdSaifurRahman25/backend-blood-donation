import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDB, getDatabaseStatus } from "./config/db.js";
import { getRedisStatus } from "./config/redis.js";
import {
  globalErrorHandler,
  notFoundHandler,
} from "./middlewares/errorHandler.js";
import { getBetterAuthHandler } from "./modules/auth/auth.config.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import donationRoutes from "./modules/donations/donation.routes.js";
import fundRoutes from "./modules/funding/fund.routes.js";
import statsRoutes from "./modules/stats/stats.routes.js";
import chatbotRoutes from "./modules/chatbot/chatbot.routes.js";
import contactRoutes from "./modules/contact/contact.routes.js";
import partnerGroupRoutes from "./modules/partner-groups/partner-group.routes.js";
import emergencyRoutes from "./modules/emergency/emergency.routes.js";

const app = express();

const allowedOrigins = env.clientUrl
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);

// Ensure MongoDB is connected on serverless cold starts before handling requests
app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

app.all("/api/better-auth/*splat", (req, res, next) => {
  return getBetterAuthHandler()(req, res, next);
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", async (_req: Request, res: Response) => {
  const redis = await getRedisStatus();
  res.status(200).json({
    ok: true,
    message: "Backend is running",
    environment: env.nodeEnv,
    database: getDatabaseStatus(),
    redis,
  });
});

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ ok: true, message: "Server is working..." });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/donation-requests", donationRoutes);
app.use("/api/funds", fundRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/partner-groups", partnerGroupRoutes);
app.use("/api/emergency", emergencyRoutes);

app.use(notFoundHandler);
app.use(globalErrorHandler);

/**
 * Connects to MongoDB first, then starts listening for HTTP requests locally.
 */
async function startServer(): Promise<void> {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;
