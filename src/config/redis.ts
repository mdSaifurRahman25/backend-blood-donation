import { Redis } from "ioredis";
import { env } from "./env.js";

let redisClient: Redis | null = null;

/**
 * Returns a shared lazy ioredis client when REDIS_URL is configured.
 */
export function getRedisClient(): Redis | null {
  if (!env.redisUrl) return null;

  if (!redisClient) {
    redisClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 4000,
      enableReadyCheck: true,
      lazyConnect: true,
    });

    redisClient.on("error", (err: Error) => {
      console.warn("Redis warning:", err.message);
    });
  }

  return redisClient;
}

/**
 * Checks live Redis connectivity for `/health` without throwing.
 */
export async function getRedisStatus(): Promise<string> {
  const client = getRedisClient();
  if (!client) return "not_configured";

  try {
    if (client.status === "wait") {
      await client.connect();
    }
    const pong = await client.ping();
    return pong === "PONG" ? "connected" : client.status;
  } catch {
    return "disconnected";
  }
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    if (client.status === "wait") await client.connect();
    const raw = await client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSetJson(
  key: string,
  value: unknown,
  ttlSeconds = 30
): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    if (client.status === "wait") await client.connect();
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}
