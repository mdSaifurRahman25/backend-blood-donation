import dotenv from "dotenv";

dotenv.config();

/**
 * Reads an environment variable and returns a fallback when unset or blank.
 */
function getEnvOrDefault(key: string, fallback: string): string {
  const value = process.env[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

/**
 * Parses a positive integer environment variable with a safe default.
 */
function getPort(key: string, fallback: number): number {
  const raw = process.env[key]?.trim();
  if (!raw) return fallback;

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid port environment variable ${key}: "${raw}"`);
  }
  return parsed;
}

const rawClientUrl = getEnvOrDefault("CLIENT_URL", "http://localhost:3000");
const allowedClientUrls = rawClientUrl
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const primaryClientUrl = allowedClientUrls[0] ?? "http://localhost:3000";

export const env = {
  nodeEnv: getEnvOrDefault("NODE_ENV", "development"),
  port: getPort("PORT", 5000),
  mongoUri:
    getEnvOrDefault("MONGO_URI", "") || getEnvOrDefault("MONGODB_URI", ""),
  redisUrl: getEnvOrDefault("REDIS_URL", ""),
  clientUrl: rawClientUrl,
  primaryClientUrl,
  allowedClientUrls,
  serverUrl: getEnvOrDefault("SERVER_URL", "http://localhost:5000").replace(
    /\/+$/,
    ""
  ),
  jwtSecret: getEnvOrDefault("JWT_SECRET", "dev-bloodlink-jwt-secret-change-me"),
  jwtExpiresIn: getEnvOrDefault("JWT_EXPIRES_IN", "7d"),
  betterAuthSecret: getEnvOrDefault(
    "BETTER_AUTH_SECRET",
    "dev-bloodlink-better-auth-secret-change-me-32chars"
  ),
  sslcommerzStoreId: getEnvOrDefault("SSLCOMMERZ_STORE_ID", ""),
  sslcommerzStorePassword: getEnvOrDefault("SSLCOMMERZ_STORE_PASSWORD", ""),
  sslcommerzIsLive: getEnvOrDefault("SSLCOMMERZ_IS_LIVE", "false") === "true",
  geminiApiKey: getEnvOrDefault("GEMINI_API_KEY", ""),
  googleClientId: getEnvOrDefault("GOOGLE_CLIENT_ID", ""),
  googleClientSecret: getEnvOrDefault("GOOGLE_CLIENT_SECRET", ""),
} as const;
