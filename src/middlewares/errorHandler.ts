import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  Response,
} from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

interface NormalizedError {
  statusCode: number;
  message: string;
}

function getDuplicateKeyMessage(err: object): string {
  if ("keyValue" in err) {
    const keyValue = (err as { keyValue?: unknown }).keyValue;
    if (keyValue && typeof keyValue === "object") {
      const firstField = Object.keys(keyValue)[0];
      if (firstField) {
        return `${firstField} already exists`;
      }
    }
  }
  return "Duplicate value already exists";
}

function normalizeError(err: unknown): NormalizedError {
  if (err instanceof AppError) {
    return { statusCode: err.statusCode, message: err.message };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors)
      .map((item) => item.message)
      .join(", ");
    return {
      statusCode: 400,
      message: details || "Validation failed",
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      message: `Invalid ${err.path}: ${String(err.value)}`,
    };
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  ) {
    return {
      statusCode: 409,
      message: getDuplicateKeyMessage(err),
    };
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: unknown }).status === 400
  ) {
    return {
      statusCode: 400,
      message: "Invalid JSON payload",
    };
  }

  return {
    statusCode: 500,
    message:
      env.nodeEnv === "development" && err instanceof Error
        ? err.message
        : "Internal server error",
  };
}

/**
 * Responds with 404 JSON for any unmatched route.
 */
export function notFoundHandler(
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  res.status(404).json({
    ok: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized Express error-handling middleware returning consistent JSON errors.
 */
export const globalErrorHandler: ErrorRequestHandler = (
  err,
  _req,
  res,
  _next
) => {
  const { statusCode, message } = normalizeError(err);

  if (statusCode >= 500) {
    console.error("Unhandled server error:", err);
  }

  res.status(statusCode).json({
    ok: false,
    message,
    ...(env.nodeEnv === "development" && err instanceof Error && err.stack
      ? { stack: err.stack }
      : {}),
  });
};
