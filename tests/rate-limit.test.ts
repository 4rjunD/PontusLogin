/**
 * Rate Limiting Tests
 */

import { RateLimiter } from '../auth/lib/services/rate-limit.service';

// Mock Redis
jest.mock('../auth/lib/redis', () => ({
  getRedis: jest.fn(() => ({
    get: jest.fn(),
    setex: jest.fn(),
    incr: jest.fn(),
    del: jest.fn(),
  })),
}));

jest.mock('../auth/lib/config', () => ({
  getConfig: jest.fn(() => ({
    rateLimit: {
      maxAttempts: 5,
      windowMs: 900000, // 15 minutes
    },
  })),
}));

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter();
    jest.clearAllMocks();
  });

  it('should allow requests within rate limit', async () => {
    const redis = require('../auth/lib/redis').getRedis();
    redis().get.mockResolvedValue('3'); // 3 attempts
    redis().pttl.mockResolvedValue(300000); // 5 minutes left

    const result = await rateLimiter.checkRateLimit('ip:1.2.3.4');

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2); // 5 max - 3 current = 2 remaining
    expect(result.blocked).toBe(false);
  });

  it('should block requests exceeding rate limit', async () => {
    const redis = require('../auth/lib/redis').getRedis();
    redis().get.mockResolvedValue('5'); // 5 attempts (at limit)
    redis().pttl.mockResolvedValue(300000);

    const result = await rateLimiter.checkRateLimit('ip:1.2.3.4');

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.blocked).toBe(true);
    expect(result.blockedUntil).toBeDefined();
  });

  it('should allow requests after block expires', async () => {
    const redis = require('../auth/lib/redis').getRedis();
    const pastTime = Date.now() - 1000; // 1 second ago
    redis().get
      .mockResolvedValueOnce(pastTime.toString()) // Block expired
      .mockResolvedValueOnce('0'); // No attempts
    redis().pttl.mockResolvedValue(-1); // No TTL

    const result = await rateLimiter.checkRateLimit('ip:1.2.3.4');

    expect(result.allowed).toBe(true);
    expect(result.blocked).toBe(false);
  });
});

