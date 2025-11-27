/**
 * Cryptographic Challenge Service
 * 
 * Implements proof-of-work challenges to prevent mass automated attacks
 * - Client must solve computational puzzle before submitting
 * - Adjustable difficulty based on risk level
 * - Prevents brute-force at scale
 * 
 * This is similar to Bitcoin mining but much lighter
 */

import { getRedis } from '../redis';
import crypto from 'crypto';
import { sha256 } from '../utils/crypto';

export interface Challenge {
  id: string;
  challenge: string;
  difficulty: number; // Number of leading zeros required in hash
  expiresAt: Date;
}

export interface ChallengeVerification {
  valid: boolean;
  timeTaken?: number;
  errorCode?: string;
}

export class ChallengeService {
  private redis = getRedis();

  /**
   * Generate a cryptographic challenge
   * Client must find a nonce that produces a hash with N leading zeros
   * 
   * @param riskScore - Higher risk = harder challenge
   */
  async generateChallenge(riskScore: number): Promise<Challenge> {
    // Adjust difficulty based on risk
    let difficulty = 4; // Default: 4 leading zeros (~16 attempts avg)
    
    if (riskScore >= 60) {
      difficulty = 6; // High risk: 6 zeros (~4096 attempts)
    } else if (riskScore >= 30) {
      difficulty = 5; // Medium risk: 5 zeros (~256 attempts)
    }
    // Low risk: 4 zeros is fine

    const challengeId = crypto.randomBytes(16).toString('hex');
    const challengeData = crypto.randomBytes(32).toString('hex');
    
    const challenge: Challenge = {
      id: challengeId,
      challenge: challengeData,
      difficulty,
      expiresAt: new Date(Date.now() + 300000), // 5 minutes
    };

    // Store in Redis
    await this.redis.setex(
      `challenge:${challengeId}`,
      300, // 5 minutes
      JSON.stringify({
        challenge: challengeData,
        difficulty,
        createdAt: Date.now(),
      })
    );

    return challenge;
  }

  /**
   * Verify challenge solution
   * Client must provide a nonce that produces valid hash
   */
  async verifyChallenge(
    challengeId: string,
    nonce: string
  ): Promise<ChallengeVerification> {
    try {
      // Get challenge from Redis
      const data = await this.redis.get(`challenge:${challengeId}`);
      if (!data) {
        return { valid: false, errorCode: 'challenge_expired' };
      }

      const { challenge, difficulty, createdAt } = JSON.parse(data);

      // Verify the proof of work
      const hash = sha256(challenge + nonce);
      const leadingZeros = this.countLeadingZeros(hash);

      if (leadingZeros < difficulty) {
        return { valid: false, errorCode: 'invalid_solution' };
      }

      // Check if solved too quickly (impossible for humans, suggests pre-computation)
      const timeTaken = Date.now() - createdAt;
      if (timeTaken < 100) {
        // Solved in < 100ms is suspicious for difficulty 4+
        return { valid: false, errorCode: 'solved_too_fast' };
      }

      // Delete challenge (one-time use)
      await this.redis.del(`challenge:${challengeId}`);

      return { valid: true, timeTaken };
    } catch (error) {
      console.error('Challenge verification error:', error);
      return { valid: false, errorCode: 'verification_error' };
    }
  }

  /**
   * Count leading zeros in hex string
   */
  private countLeadingZeros(hexString: string): number {
    let count = 0;
    for (const char of hexString) {
      if (char === '0') {
        count++;
      } else {
        break;
      }
    }
    return count;
  }

  /**
   * Check if client is rate limited from getting challenges
   * Prevents challenge farming
   */
  async checkChallengeRateLimit(identifier: string): Promise<boolean> {
    const key = `challenge_rate:${identifier}`;
    const count = await this.redis.get(key);
    
    if (count && parseInt(count) > 10) {
      // More than 10 challenges in 5 minutes
      return false;
    }

    await this.redis.incr(key);
    await this.redis.expire(key, 300);
    return true;
  }
}

// Singleton
let challengeService: ChallengeService | null = null;

export function getChallengeService(): ChallengeService {
  if (!challengeService) {
    challengeService = new ChallengeService();
  }
  return challengeService;
}

