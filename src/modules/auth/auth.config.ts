import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { toNodeHandler } from "better-auth/node";
import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { env } from "../../config/env.js";

let cachedHandler: RequestHandler | null = null;

/**
 * Lazily initializes BetterAuth with the active Mongoose MongoDB client
 * and returns an Express-compatible handler.
 */
export function getBetterAuthHandler(): RequestHandler {
  if (!cachedHandler) {
    const db = mongoose.connection.getClient().db() as unknown as Parameters<
      typeof mongodbAdapter
    >[0];
    const authInstance = betterAuth({
      database: mongodbAdapter(db),
      secret: env.betterAuthSecret,
      baseURL: env.serverUrl,
      basePath: "/api/better-auth",
      trustedOrigins: env.allowedClientUrls,
      emailAndPassword: {
        enabled: true,
      },
    });
    const nodeHandler = toNodeHandler(authInstance);
    cachedHandler = (req, res, next) => {
      void Promise.resolve(nodeHandler(req, res)).catch(next);
    };
  }
  return cachedHandler;
}
