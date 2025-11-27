/**
 * Rate Limiting Service
 * 
 * Implements progressive rate limiting with Redis backend
 * - IP-based limiting
 * - Email-based limiting
 * - Progressive backoff on repeated failures
 * - Automatic unblocking after cooldown period
 */

import { getRedis } from '../redis';
import { getConfig } from '../config';
import { sanitizeRateLimitKey } from '../utils/validation';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  blocked: boolean;
  blockedUntil?: Date;
}

export interface RateLimitOptions {
  maxAttempts?: number;
  windowMs?: number;
  blockDurationMs?: number;
}

/**
 * Rate Limiter Class
 */
export class RateLimiter {
  private redis = getRedis();
  private config = getConfig();

  /**
   * Check rate limit for a given key
   * @param identifier - Unique identifier (e.g., 'ip:1.2.3.4' or 'email:user@example.com')
   * @param options - Rate limit options
   */
  async checkRateLimit(
    identifier: string,
    options?: RateLimitOptions
  ): Promise<RateLimitResult> {
    const key = sanitizeRateLimitKey(`ratelimit:${identifier}`);
    const blockKey = `${key}:blocked`;
    
    const maxAttempts = options?.maxAttempts || this.config.rateLimit.maxAttempts;
    const windowMs = options?.windowMs || this.config.rateLimit.windowMs;
    const blockDurationMs = options?.blockDurationMs || windowMs * 2;

    // Check if currently blocked
    const blockedUntil = await this.redis.get(blockKey);
    if (blockedUntil) {
      const blockedUntilDate = new Date(parseInt(blockedUntil));
      if (blockedUntilDate > new Date()) {
        return {
          allowed: false,
          remaining: 0,
          resetAt: blockedUntilDate,
          blocked: true,
          blockedUntil: blockedUntilDate,
        };
      } else {
        // Block expired, clean up
        await this.redis.del(blockKey);
      }
    }

    // Get current attempt count
    const current = await this.redis.get(key);
    const attempts = current ? parseInt(current) : 0;
    const remaining = Math.max(0, maxAttempts - attempts);

    // Calculate reset time
    const ttl = await this.redis.pttl(key);
    const resetAt = ttl > 0 
      ? new Date(Date.now() + ttl)
      : new Date(Date.now() + windowMs);

    if (attempts >= maxAttempts) {
      // Exceeded rate limit - block the identifier
      const blockedUntilDate = new Date(Date.now() + blockDurationMs);
      await this.redis.setex(
        blockKey,
        Math.ceil(blockDurationMs / 1000),
        blockedUntilDate.getTime().toString()
      );

      return {
        allowed: false,
        remaining: 0,
        resetAt: blockedUntilDate,
        blocked: true,
        blockedUntil: blockedUntilDate,
      };
    }

    return {
      allowed: true,
      remaining,
      resetAt,
      blocked: false,
    };
  }

  /**
   * Record a failed attempt
   * @param identifier - Unique identifier
   * @param options - Rate limit options
   */
  async recordAttempt(
    identifier: string,
    options?: RateLimitOptions
  ): Promise<void> {
    const key = sanitizeRateLimitKey(`ratelimit:${identifier}`);
    const windowMs = options?.windowMs || this.config.rateLimit.windowMs;
    const windowSeconds = Math.ceil(windowMs / 1000);

    const current = await this.redis.get(key);
    
    if (current) {
      // Increment existing counter
      await this.redis.incr(key);
    } else {
      // Start new window
      await this.redis.setex(key, windowSeconds, '1');
    }
  }

  /**
   * Reset rate limit for an identifier
   * Use sparingly - typically only after successful MFA or manual review
   */
  async resetRateLimit(identifier: string): Promise<void> {
    const key = sanitizeRateLimitKey(`ratelimit:${identifier}`);
    const blockKey = `${key}:blocked`;
    
    await this.redis.del(key);
    await this.redis.del(blockKey);
  }

  /**
   * Check if identifier is currently blocked
   */
  async isBlocked(identifier: string): Promise<boolean> {
    const key = sanitizeRateLimitKey(`ratelimit:${identifier}`);
    const blockKey = `${key}:blocked`;
    
    const blockedUntil = await this.redis.get(blockKey);
    if (!blockedUntil) return false;
    
    const blockedUntilDate = new Date(parseInt(blockedUntil));
    return blockedUntilDate > new Date();
  }

  /**
   * Get remaining attempts before rate limit
   */
  async getRemainingAttempts(
    identifier: string,
    options?: RateLimitOptions
  ): Promise<number> {
    const key = sanitizeRateLimitKey(`ratelimit:${identifier}`);
    const maxAttempts = options?.maxAttempts || this.config.rateLimit.maxAttempts;
    
    const current = await this.redis.get(key);
    const attempts = current ? parseInt(current) : 0;
    
    return Math.max(0, maxAttempts - attempts);
  }

  /**
   * Advanced: Progressive backoff
   * Increases block duration with each subsequent block
   */
  async recordBlockWithBackoff(identifier: string): Promise<void> {
    const backoffKey = sanitizeRateLimitKey(`ratelimit:${identifier}:backoff`);
    const blockKey = sanitizeRateLimitKey(`ratelimit:${identifier}:blocked`);
    
    // Get current backoff level
    const currentBackoff = await this.redis.get(backoffKey);
    const backoffLevel = currentBackoff ? parseInt(currentBackoff) : 0;
    
    // Calculate exponential backoff (5min, 15min, 1hr, 4hr, 12hr, 24hr)
    const backoffMultipliers = [5, 15, 60, 240, 720, 1440];
    const backoffMinutes = backoffMultipliers[Math.min(backoffLevel, backoffMultipliers.length - 1)];
    const blockDurationMs = backoffMinutes * 60 * 1000;
    
    // Set block
    const blockedUntilDate = new Date(Date.now() + blockDurationMs);
    await this.redis.setex(
      blockKey,
      Math.ceil(blockDurationMs / 1000),
      blockedUntilDate.getTime().toString()
    );
    
    // Increment backoff level (keep for 7 days)
    await this.redis.setex(backoffKey, 7 * 24 * 60 * 60, (backoffLevel + 1).toString());
    
    console.warn(
      `Rate limit block with backoff: ${identifier}, level: ${backoffLevel + 1}, duration: ${backoffMinutes}min`
    );
  }

  /**
   * Check multiple identifiers (IP + Email)
   * Returns the most restrictive result
   */
  async checkMultiple(
    identifiers: string[],
    options?: RateLimitOptions
  ): Promise<RateLimitResult> {
    const results = await Promise.all(
      identifiers.map(id => this.checkRateLimit(id, options))
    );

    // If any identifier is blocked, return blocked
    const blocked = results.find(r => r.blocked);
    if (blocked) return blocked;

    // If any identifier is not allowed, return not allowed
    const notAllowed = results.find(r => !r.allowed);
    if (notAllowed) return notAllowed;

    // Return the most restrictive allowed result
    const mostRestrictive = results.reduce((prev, curr) => 
      curr.remaining < prev.remaining ? curr : prev
    );

    return mostRestrictive;
  }

  /**
   * Record attempt for multiple identifiers
   */
  async recordMultipleAttempts(
    identifiers: string[],
    options?: RateLimitOptions
  ): Promise<void> {
    await Promise.all(
      identifiers.map(id => this.recordAttempt(id, options))
    );
  }
}

// Singleton instance
let rateLimiter: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (!rateLimiter) {
    rateLimiter = new RateLimiter();
  }
  return rateLimiter;
}

