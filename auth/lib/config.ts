/**
 * Configuration Management
 * Centralized, type-safe configuration loading from environment variables
 */

import { AuthConfig } from '../types';

/**
 * Load and validate configuration from environment variables
 * Throws error if required variables are missing
 */
export function loadConfig(): AuthConfig {
  const required = [
    'DATABASE_URL',
    'REDIS_URL',
    'SESSION_SECRET',
    'COOKIE_SECRET',
    'RP_ID',
    'RP_NAME',
    'RP_ORIGIN',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASSWORD',
    'EMAIL_FROM',
    // TURNSTILE keys are now optional - we use advanced bot detection instead
  ];

  const missing = required.filter(key => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      'Please check your .env file against .env.example'
    );
  }

  // Validate session secret length
  if (process.env.SESSION_SECRET!.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long');
  }

  if (process.env.COOKIE_SECRET!.length < 32) {
    throw new Error('COOKIE_SECRET must be at least 32 characters long');
  }

  return {
    database: {
      url: process.env.DATABASE_URL!,
    },
    redis: {
      url: process.env.REDIS_URL!,
    },
    session: {
      secret: process.env.SESSION_SECRET!,
      maxAge: parseInt(process.env.SESSION_MAX_AGE || '3600', 10),
      rememberMaxAge: parseInt(process.env.SESSION_REMEMBER_MAX_AGE || '2592000', 10),
    },
    cookie: {
      secret: process.env.COOKIE_SECRET!,
      name: 'pontus_session',
    },
    webauthn: {
      rpId: process.env.RP_ID!,
      rpName: process.env.RP_NAME!,
      rpOrigin: process.env.RP_ORIGIN!,
    },
    email: {
      smtp: {
        host: process.env.SMTP_HOST!,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER!,
          pass: process.env.SMTP_PASSWORD!,
        },
      },
      from: process.env.EMAIL_FROM!,
    },
    turnstile: {
      siteKey: process.env.TURNSTILE_SITE_KEY || 'LOCAL_BOT_DETECTION',
      secretKey: process.env.TURNSTILE_SECRET_KEY || 'LOCAL_BOT_DETECTION',
    },
    rateLimit: {
      maxAttempts: parseInt(process.env.RATE_LIMIT_MAX_ATTEMPTS || '5', 10),
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    },
    magicLink: {
      expirySeconds: parseInt(process.env.MAGIC_LINK_EXPIRY || '600', 10),
    },
    risk: {
      mediumThreshold: parseInt(process.env.RISK_SCORE_THRESHOLD_MEDIUM || '30', 10),
      highThreshold: parseInt(process.env.RISK_SCORE_THRESHOLD_HIGH || '60', 10),
    },
  };
}

// Singleton instance
let config: AuthConfig | null = null;

export function getConfig(): AuthConfig {
  if (!config) {
    config = loadConfig();
  }
  return config;
}

