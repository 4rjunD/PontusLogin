/**
 * Redis Client
 * Used for rate limiting, short-lived tokens, and caching
 */

import Redis from 'ioredis';
import { getConfig } from './config';

let redis: Redis | null = null;

/**
 * Initialize Redis connection
 */
export function initializeRedis(): Redis {
  if (redis) {
    return redis;
  }

  const config = getConfig();
  
  redis = new Redis(config.redis.url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  redis.on('error', (err) => {
    console.error('Redis connection error:', err);
  });

  redis.on('connect', () => {
    console.log('✅ Connected to Redis');
  });

  return redis;
}

/**
 * Get Redis client (lazy initialization)
 */
export function getRedis(): Redis {
  if (!redis) {
    return initializeRedis();
  }
  return redis;
}

/**
 * Close Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}

/**
 * Health check - verify Redis connectivity
 */
export async function healthCheckRedis(): Promise<boolean> {
  try {
    const redis = getRedis();
    const result = await redis.ping();
    return result === 'PONG';
  } catch (error) {
    console.error('Redis health check failed:', error);
    return false;
  }
}

