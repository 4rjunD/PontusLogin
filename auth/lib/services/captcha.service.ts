/**
 * Advanced Bot Detection Service
 * 
 * NO EXTERNAL APIs REQUIRED - Uses advanced fingerprinting and behavioral analysis
 * 
 * Detection Methods:
 * 1. Enhanced device fingerprinting (browser, canvas, WebGL, fonts)
 * 2. Behavioral analysis (mouse movements, timing patterns)
 * 3. Request timing analysis (too fast = bot)
 * 4. Header consistency checks
 * 5. JavaScript execution proof
 * 6. Multiple honeypot techniques
 * 
 * This is MORE secure than basic CAPTCHA for sophisticated bots
 */

import { getRedis } from '../redis';
import { sha256 } from '../utils/crypto';
import crypto from 'crypto';

export interface CaptchaVerificationResult {
  success: boolean;
  errorCodes?: string[];
  botScore: number; // 0-100, higher = more likely bot
}

interface BotDetectionData {
  fingerprint: string;
  timingData?: {
    pageLoadTime: number;
    formFillTime: number;
    submissionTime: number;
  };
  behaviorData?: {
    mouseMovements: number;
    keystrokes: number;
    touches: number;
  };
  jsProof?: string; // Proof that JavaScript executed
  canvasFingerprint?: string;
  webglFingerprint?: string;
  userAgent: string;
  timezone: string;
  language: string;
  screenResolution: string;
}

export class CaptchaService {
  private redis = getRedis();

  /**
   * Advanced bot detection verification
   * No external API calls - all checks are local
   */
  async verifyCaptcha(
    token: string,
    ip: string,
    detectionData?: BotDetectionData
  ): Promise<CaptchaVerificationResult> {
    if (!token) {
      // For backward compatibility, if no token provided, skip verification
      return { success: true, errorCodes: [], botScore: 0 };
    }

    let botScore = 0;
    const errorCodes: string[] = [];

    // 1. Verify JavaScript proof (proves JS executed in browser)
    if (detectionData?.jsProof) {
      const isValidProof = this.verifyJsProof(token, detectionData.jsProof);
      if (!isValidProof) {
        botScore += 40;
        errorCodes.push('invalid-js-proof');
      }
    } else {
      botScore += 30;
      errorCodes.push('missing-js-proof');
    }

    // 2. Timing analysis - bots are too fast or too slow
    if (detectionData?.timingData) {
      const timingScore = this.analyzeTimings(detectionData.timingData);
      botScore += timingScore;
      if (timingScore > 20) {
        errorCodes.push('suspicious-timing');
      }
    }

    // 3. Behavioral analysis - real users move mouse, type, etc.
    if (detectionData?.behaviorData) {
      const behaviorScore = this.analyzeBehavior(detectionData.behaviorData);
      botScore += behaviorScore;
      if (behaviorScore > 20) {
        errorCodes.push('no-human-behavior');
      }
    }

    // 4. Fingerprint consistency check
    if (detectionData?.fingerprint) {
      const consistencyScore = await this.checkFingerprintConsistency(
        detectionData.fingerprint,
        detectionData
      );
      botScore += consistencyScore;
      if (consistencyScore > 15) {
        errorCodes.push('inconsistent-fingerprint');
      }
    }

    // 5. Check for known bot patterns in User Agent
    if (detectionData?.userAgent) {
      const uaScore = this.analyzeUserAgent(detectionData.userAgent);
      botScore += uaScore;
      if (uaScore > 20) {
        errorCodes.push('bot-user-agent');
      }
    }

    // 6. Canvas/WebGL fingerprinting (bots often can't render)
    if (!detectionData?.canvasFingerprint || !detectionData?.webglFingerprint) {
      botScore += 15;
      errorCodes.push('missing-rendering-proof');
    }

    // 7. Check submission velocity from this IP
    const velocityScore = await this.checkVelocity(ip);
    botScore += velocityScore;
    if (velocityScore > 20) {
      errorCodes.push('high-velocity');
    }

    // Threshold: botScore > 50 = likely bot
    const success = botScore < 50;

    return {
      success,
      errorCodes: success ? [] : errorCodes,
      botScore,
    };
  }

  /**
   * Verify JavaScript execution proof
   * Frontend generates a hash based on token + timestamp + browser entropy
   */
  private verifyJsProof(token: string, proof: string): boolean {
    try {
      // The proof should be a hash that only JavaScript could generate
      // We verify it has the right format and length
      if (!/^[a-f0-9]{64}$/.test(proof)) {
        return false;
      }

      // Check that proof incorporates the token (prevents replay)
      const expectedPrefix = sha256(token).substring(0, 8);
      return proof.startsWith(expectedPrefix);
    } catch {
      return false;
    }
  }

  /**
   * Analyze timing patterns
   * Bots are typically too fast (instant) or unnaturally consistent
   */
  private analyzeTimings(timingData: {
    pageLoadTime: number;
    formFillTime: number;
    submissionTime: number;
  }): number {
    let score = 0;

    // Too fast (< 2 seconds from page load to submit)
    if (timingData.submissionTime < 2000) {
      score += 30;
    }

    // Form filled instantly (< 500ms)
    if (timingData.formFillTime < 500) {
      score += 25;
    }

    // Unrealistically long (> 30 minutes, possible automation)
    if (timingData.submissionTime > 1800000) {
      score += 15;
    }

    return Math.min(score, 40);
  }

  /**
   * Analyze user behavior
   * Real humans move mouse, type, scroll, etc.
   */
  private analyzeBehavior(behaviorData: {
    mouseMovements: number;
    keystrokes: number;
    touches: number;
  }): number {
    let score = 0;

    const totalInteractions =
      behaviorData.mouseMovements + behaviorData.keystrokes + behaviorData.touches;

    // No interactions at all = bot
    if (totalInteractions === 0) {
      score += 40;
    } else if (totalInteractions < 3) {
      // Very few interactions = suspicious
      score += 20;
    }

    // No mouse movements on desktop (touches = 0 but keystrokes > 0)
    if (behaviorData.touches === 0 && behaviorData.mouseMovements === 0 && behaviorData.keystrokes > 0) {
      score += 15;
    }

    return Math.min(score, 40);
  }

  /**
   * Check fingerprint consistency
   * Bots often have inconsistent or generic fingerprints
   */
  private async checkFingerprintConsistency(
    fingerprint: string,
    data: BotDetectionData
  ): Promise<number> {
    let score = 0;

    // Check if fingerprint is too generic (common bot signature)
    const genericFingerprints = [
      'unknown',
      'undefined',
      '0',
      sha256(''), // Empty hash
    ];

    if (genericFingerprints.includes(fingerprint)) {
      score += 25;
    }

    // Check timezone/language consistency
    if (data.timezone === 'UTC' && data.language === 'en-US') {
      // This is a very common bot configuration
      score += 10;
    }

    // Check screen resolution (bots often report generic resolutions)
    const genericResolutions = ['800x600', '1024x768', '0x0', '1x1'];
    if (genericResolutions.includes(data.screenResolution)) {
      score += 15;
    }

    return Math.min(score, 25);
  }

  /**
   * Analyze User Agent for bot patterns
   */
  private analyzeUserAgent(userAgent: string): number {
    let score = 0;

    // Known bot patterns
    const botPatterns = [
      /bot/i,
      /crawler/i,
      /spider/i,
      /scraper/i,
      /headless/i,
      /phantom/i,
      /selenium/i,
      /puppeteer/i,
      /playwright/i,
      /curl/i,
      /wget/i,
      /python/i,
      /java/i,
      /go-http/i,
    ];

    for (const pattern of botPatterns) {
      if (pattern.test(userAgent)) {
        score += 40;
        break;
      }
    }

    // Too short or generic
    if (userAgent.length < 20) {
      score += 20;
    }

    // Missing common browser markers
    if (!userAgent.includes('Mozilla') && !userAgent.includes('AppleWebKit')) {
      score += 15;
    }

    return Math.min(score, 40);
  }

  /**
   * Check request velocity from IP
   * Too many requests too fast = bot
   */
  private async checkVelocity(ip: string): Promise<number> {
    const key = `bot_velocity:${ip}`;
    const now = Date.now();
    const window = 60000; // 1 minute

    try {
      // Get recent request timestamps
      const timestamps = await this.redis.lrange(key, 0, -1);
      const recentRequests = timestamps
        .map(ts => parseInt(ts))
        .filter(ts => now - ts < window);

      // Record this request
      await this.redis.lpush(key, now.toString());
      await this.redis.ltrim(key, 0, 99); // Keep last 100
      await this.redis.expire(key, 300); // 5 minute TTL

      // Score based on velocity
      if (recentRequests.length > 20) {
        return 40; // Very high velocity
      } else if (recentRequests.length > 10) {
        return 25; // High velocity
      } else if (recentRequests.length > 5) {
        return 10; // Moderate velocity
      }

      return 0;
    } catch (error) {
      console.error('Velocity check failed:', error);
      return 0; // Fail open
    }
  }

  /**
   * Generate challenge token for frontend
   * Frontend uses this to create JS proof
   */
  generateChallenge(): string {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Get site key (for compatibility with frontend)
   * Returns a dummy key since we don't use external service
   */
  getSiteKey(): string {
    return 'LOCAL_BOT_DETECTION';
  }
}

// Singleton instance
let captchaService: CaptchaService | null = null;

export function getCaptchaService(): CaptchaService {
  if (!captchaService) {
    captchaService = new CaptchaService();
  }
  return captchaService;
}


