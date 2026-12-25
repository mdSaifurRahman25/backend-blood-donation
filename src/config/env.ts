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

export const env = {
  nodeEnv: getEnvOrDefault("NODE_ENV", "development"),
  port: getPort("PORT", 5000),
  mongoUri: getEnvOrDefault("MONGODB_URI", ""),
  clientUrl: getEnvOrDefault("CLIENT_URL", "http://localhost:3000"),
} as const;
