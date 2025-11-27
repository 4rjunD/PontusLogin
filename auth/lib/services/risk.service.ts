/**
 * Risk Assessment Service
 * 
 * Evaluates login attempts based on multiple risk factors:
 * - Device recognition
 * - IP reputation
 * - Failed attempt history
 * - Velocity checks
 * - User agent consistency
 * 
 * Risk scores range from 0-100:
 * - 0-29: Low risk
 * - 30-59: Medium risk
 * - 60-89: High risk
 * - 90-100: Critical risk
 */

import { query } from '../db';
import { getConfig } from '../config';
import { RiskAssessment, DeviceFingerprint } from '../../types';
import { generateDeviceFingerprint } from '../utils/crypto';
import { isValidIP } from '../utils/validation';
import UAParser from 'ua-parser-js';

export class RiskService {
  private config = getConfig();

  /**
   * Assess risk for a login attempt
   */
  async assessRisk(params: {
    email: string;
    ip: string;
    userAgent: string;
    deviceFingerprintHash?: string;
    userId?: string;
  }): Promise<RiskAssessment> {
    let score = 0;
    const factors = {
      new_device: false,
      new_location: false,
      high_failure_rate: false,
      suspicious_ip: false,
      velocity_abuse: false,
      user_agent_mismatch: false,
    };

    // 1. Check device fingerprint (20 points if new device)
    if (params.deviceFingerprintHash) {
      const deviceInfo = await this.getDeviceInfo(params.deviceFingerprintHash);
      
      if (!deviceInfo) {
        // Completely new device
        factors.new_device = true;
        score += 20;
      } else if (!deviceInfo.is_trusted) {
        // Known but untrusted device
        score += 10;
      } else if (deviceInfo.failed_logins > 3) {
        // Trusted device with failures
        factors.high_failure_rate = true;
        score += 5;
      }
    } else {
      // No fingerprint provided = higher risk
      score += 15;
    }

    // 2. Check IP reputation (25 points if suspicious)
    const ipReputation = await this.checkIPReputation(params.ip, params.userId);
    if (ipReputation.suspicious) {
      factors.suspicious_ip = true;
      score += 25;
    }
    if (ipReputation.newLocation) {
      factors.new_location = true;
      score += 15;
    }

    // 3. Check recent failed attempts (20 points)
    const recentFailures = await this.getRecentFailedAttempts(params.email, params.ip);
    if (recentFailures >= 3) {
      factors.high_failure_rate = true;
      score += 20;
    } else if (recentFailures > 0) {
      score += recentFailures * 5;
    }

    // 4. Check velocity (login attempts from multiple IPs) (15 points)
    if (params.userId) {
      const velocityRisk = await this.checkVelocity(params.userId);
      if (velocityRisk) {
        factors.velocity_abuse = true;
        score += 15;
      }
    }

    // 5. User agent consistency check (10 points)
    if (params.userId) {
      const uaMismatch = await this.checkUserAgentConsistency(
        params.userId,
        params.userAgent
      );
      if (uaMismatch) {
        factors.user_agent_mismatch = true;
        score += 10;
      }
    }

    // Cap score at 100
    score = Math.min(score, 100);

    // Determine risk level
    let level: 'low' | 'medium' | 'high' | 'critical';
    if (score >= 90) level = 'critical';
    else if (score >= this.config.risk.highThreshold) level = 'high';
    else if (score >= this.config.risk.mediumThreshold) level = 'medium';
    else level = 'low';

    // Determine required actions based on risk level
    const actions = {
      require_captcha: score >= this.config.risk.mediumThreshold,
      require_step_up_auth: score >= this.config.risk.highThreshold,
      block_login: score >= 90,
      alert_user: score >= this.config.risk.highThreshold,
    };

    return {
      score,
      level,
      factors,
      actions,
    };
  }

  /**
   * Get or create device fingerprint
   */
  async getOrCreateDeviceFingerprint(params: {
    fingerprintHash: string;
    userAgent: string;
    ip: string;
    userId?: string;
  }): Promise<DeviceFingerprint> {
    // Check if device exists
    const existing = await this.getDeviceInfo(params.fingerprintHash);
    if (existing) {
      // Update last seen
      await query(
        `UPDATE device_fingerprints 
         SET last_seen_at = NOW(), user_id = COALESCE(user_id, $1)
         WHERE fingerprint_hash = $2`,
        [params.userId || null, params.fingerprintHash]
      );
      return existing;
    }

    // Create new device
    const result = await query<DeviceFingerprint>(
      `INSERT INTO device_fingerprints 
       (fingerprint_hash, user_agent, ip_address, user_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [params.fingerprintHash, params.userAgent, params.ip, params.userId || null]
    );

    return result.rows[0];
  }

  /**
   * Mark device as trusted
   */
  async trustDevice(deviceId: string): Promise<void> {
    await query(
      `UPDATE device_fingerprints 
       SET is_trusted = true 
       WHERE id = $1`,
      [deviceId]
    );
  }

  /**
   * Record successful login for device
   */
  async recordSuccessfulLogin(fingerprintHash: string): Promise<void> {
    await query(
      `UPDATE device_fingerprints 
       SET successful_logins = successful_logins + 1,
           last_seen_at = NOW()
       WHERE fingerprint_hash = $1`,
      [fingerprintHash]
    );
  }

  /**
   * Record failed login for device
   */
  async recordFailedLogin(fingerprintHash: string): Promise<void> {
    await query(
      `UPDATE device_fingerprints 
       SET failed_logins = failed_logins + 1,
           last_seen_at = NOW()
       WHERE fingerprint_hash = $1`,
      [fingerprintHash]
    );
  }

  /**
   * Get device information
   */
  private async getDeviceInfo(fingerprintHash: string): Promise<DeviceFingerprint | null> {
    const result = await query<DeviceFingerprint>(
      `SELECT * FROM device_fingerprints WHERE fingerprint_hash = $1`,
      [fingerprintHash]
    );
    return result.rows[0] || null;
  }

  /**
   * Check IP reputation
   */
  private async checkIPReputation(
    ip: string,
    userId?: string
  ): Promise<{ suspicious: boolean; newLocation: boolean }> {
    if (!isValidIP(ip)) {
      return { suspicious: true, newLocation: true };
    }

    // Check if IP has been used before
    const ipHistory = await query(
      `SELECT COUNT(*) as count, 
              COUNT(DISTINCT user_id) as distinct_users
       FROM login_attempts 
       WHERE ip_address = $1 
       AND created_at > NOW() - INTERVAL '30 days'`,
      [ip]
    );

    const count = parseInt(ipHistory.rows[0]?.count || '0');
    const distinctUsers = parseInt(ipHistory.rows[0]?.distinct_users || '0');

    // Suspicious if many users from same IP (potential proxy/VPN/bot)
    const suspicious = distinctUsers > 10 || count > 50;

    // Check if this is a new location for the user
    let newLocation = false;
    if (userId) {
      const userIpHistory = await query(
        `SELECT COUNT(*) as count 
         FROM login_attempts 
         WHERE user_id = $1 AND ip_address = $2 AND success = true`,
        [userId, ip]
      );
      
      newLocation = parseInt(userIpHistory.rows[0]?.count || '0') === 0;
    }

    return { suspicious, newLocation };
  }

  /**
   * Get recent failed attempts count
   */
  private async getRecentFailedAttempts(email: string, ip: string): Promise<number> {
    const result = await query(
      `SELECT COUNT(*) as count 
       FROM login_attempts 
       WHERE (email = $1 OR ip_address = $2)
       AND success = false 
       AND created_at > NOW() - INTERVAL '1 hour'`,
      [email, ip]
    );

    return parseInt(result.rows[0]?.count || '0');
  }

  /**
   * Check for velocity abuse (multiple IPs in short time)
   */
  private async checkVelocity(userId: string): Promise<boolean> {
    const result = await query(
      `SELECT COUNT(DISTINCT ip_address) as distinct_ips 
       FROM login_attempts 
       WHERE user_id = $1 
       AND created_at > NOW() - INTERVAL '5 minutes'`,
      [userId]
    );

    const distinctIPs = parseInt(result.rows[0]?.distinct_ips || '0');
    return distinctIPs >= 3; // 3+ different IPs in 5 minutes = suspicious
  }

  /**
   * Check user agent consistency
   */
  private async checkUserAgentConsistency(
    userId: string,
    currentUserAgent: string
  ): Promise<boolean> {
    try {
      // Get user's recent user agents (fixed SQL - removed invalid DISTINCT with ORDER BY)
      const result = await query(
        `SELECT user_agent, created_at
         FROM sessions 
         WHERE user_id = $1 
         ORDER BY created_at DESC 
         LIMIT 5`,
        [userId]
      );

      if (result.rows.length === 0) {
        return false; // No history, can't determine
      }

      const parser = new UAParser(currentUserAgent);
      const currentBrowser = parser.getBrowser().name;
      const currentOS = parser.getOS().name;

    // Check if current UA is drastically different from previous ones
    const previousParsers = result.rows.map(row => 
      new UAParser(row.user_agent)
    );

    const hasMatchingBrowser = previousParsers.some(
      p => p.getBrowser().name === currentBrowser
    );
    const hasMatchingOS = previousParsers.some(
      p => p.getOS().name === currentOS
    );

      // Mismatch if both browser AND OS are different from all previous sessions
      return !hasMatchingBrowser && !hasMatchingOS;
    } catch (error) {
      console.error('User agent consistency check error:', error);
      return false; // Fail safe - don't block on error
    }
  }

  /**
   * Get user's trusted devices
   */
  async getTrustedDevices(userId: string): Promise<DeviceFingerprint[]> {
    const result = await query<DeviceFingerprint>(
      `SELECT * FROM device_fingerprints 
       WHERE user_id = $1 AND is_trusted = true 
       ORDER BY last_seen_at DESC`,
      [userId]
    );

    return result.rows;
  }

  /**
   * Remove device trust
   */
  async untrustDevice(deviceId: string): Promise<void> {
    await query(
      `UPDATE device_fingerprints 
       SET is_trusted = false 
       WHERE id = $1`,
      [deviceId]
    );
  }
}

// Singleton instance
let riskService: RiskService | null = null;

export function getRiskService(): RiskService {
  if (!riskService) {
    riskService = new RiskService();
  }
  return riskService;
}

