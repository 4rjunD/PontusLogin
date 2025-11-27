/**
 * Anomaly Detection Service
 * 
 * Detects unusual patterns that indicate:
 * - Account takeover attempts
 * - Credential stuffing
 * - Distributed attacks
 * - Session hijacking
 * 
 * Uses statistical analysis and pattern matching (no ML needed)
 */

import { query } from '../db';
import { getRedis } from '../redis';

export interface AnomalyScore {
  score: number; // 0-100
  anomalies: string[];
  shouldBlock: boolean;
}

export class AnomalyService {
  private redis = getRedis();

  /**
   * Analyze login pattern for anomalies
   */
  async detectAnomalies(params: {
    userId?: string;
    email: string;
    ip: string;
    userAgent: string;
    country?: string;
  }): Promise<AnomalyScore> {
    let score = 0;
    const anomalies: string[] = [];

    if (!params.userId) {
      // New user or user doesn't exist - skip detailed checks
      return { score: 0, anomalies: [], shouldBlock: false };
    }

    // 1. Impossible Travel Detection
    const travelAnomaly = await this.detectImpossibleTravel(
      params.userId,
      params.ip,
      params.country
    );
    if (travelAnomaly) {
      score += 40;
      anomalies.push('impossible_travel');
    }

    // 2. User Agent Switching Detection
    const uaAnomaly = await this.detectUserAgentSwitch(
      params.userId,
      params.userAgent
    );
    if (uaAnomaly) {
      score += 25;
      anomalies.push('user_agent_switch');
    }

    // 3. Unusual Time Pattern
    const timeAnomaly = await this.detectUnusualTime(params.userId);
    if (timeAnomaly) {
      score += 15;
      anomalies.push('unusual_time');
    }

    // 4. Multiple Accounts from Same IP
    const multiAccountAnomaly = await this.detectMultipleAccounts(params.ip);
    if (multiAccountAnomaly) {
      score += 20;
      anomalies.push('multiple_accounts_same_ip');
    }

    // 5. Failed Login Spike
    const failureSpike = await this.detectFailureSpike(params.email);
    if (failureSpike) {
      score += 30;
      anomalies.push('failure_spike');
    }

    // 6. Credential Stuffing Pattern
    const stuffingPattern = await this.detectCredentialStuffing(params.ip);
    if (stuffingPattern) {
      score += 50;
      anomalies.push('credential_stuffing');
    }

    const shouldBlock = score >= 70;

    return { score, anomalies, shouldBlock };
  }

  /**
   * Detect impossible travel (login from two distant locations too quickly)
   */
  private async detectImpossibleTravel(
    userId: string,
    currentIp: string,
    currentCountry?: string
  ): Promise<boolean> {
    try {
      // Get last login location and time
      const result = await query(
        `SELECT ip_address, created_at 
         FROM login_attempts 
         WHERE user_id = $1 AND success = true 
         ORDER BY created_at DESC 
         LIMIT 1`,
        [userId]
      );

      if (result.rows.length === 0) return false;

      const lastLogin = result.rows[0];
      const lastIp = lastLogin.ip_address;
      const lastTime = new Date(lastLogin.created_at).getTime();
      const currentTime = Date.now();
      const timeDiff = currentTime - lastTime;

      // If IPs are different and login happened within 1 hour
      if (lastIp !== currentIp && timeDiff < 3600000) {
        // Simple heuristic: different class C network = suspicious
        const lastIpPrefix = lastIp.split('.').slice(0, 2).join('.');
        const currentIpPrefix = currentIp.split('.').slice(0, 2).join('.');
        
        if (lastIpPrefix !== currentIpPrefix) {
          // Different network within 1 hour = possible impossible travel
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error('Impossible travel detection error:', error);
      return false;
    }
  }

  /**
   * Detect sudden user agent changes
   */
  private async detectUserAgentSwitch(
    userId: string,
    currentUserAgent: string
  ): Promise<boolean> {
    try {
      // Get recent user agents
      const result = await query(
        `SELECT DISTINCT user_agent 
         FROM login_attempts 
         WHERE user_id = $1 AND success = true 
         AND created_at > NOW() - INTERVAL '7 days' 
         LIMIT 5`,
        [userId]
      );

      if (result.rows.length === 0) return false;

      const recentUserAgents = result.rows.map(r => r.user_agent);

      // Extract browser and OS from current UA
      const currentBrowser = this.extractBrowser(currentUserAgent);
      const currentOS = this.extractOS(currentUserAgent);

      // Check if current UA is drastically different from recent ones
      const isDifferent = recentUserAgents.every(ua => {
        const browser = this.extractBrowser(ua);
        const os = this.extractOS(ua);
        return browser !== currentBrowser || os !== currentOS;
      });

      return isDifferent;
    } catch (error) {
      console.error('User agent switch detection error:', error);
      return false;
    }
  }

  /**
   * Detect login at unusual times for this user
   */
  private async detectUnusualTime(userId: string): Promise<boolean> {
    try {
      const currentHour = new Date().getHours();

      // Get user's typical login hours
      const result = await query(
        `SELECT EXTRACT(HOUR FROM created_at) as hour, COUNT(*) as count
         FROM login_attempts
         WHERE user_id = $1 AND success = true
         AND created_at > NOW() - INTERVAL '30 days'
         GROUP BY hour
         ORDER BY count DESC
         LIMIT 3`,
        [userId]
      );

      if (result.rows.length < 3) return false; // Not enough data

      const typicalHours = result.rows.map(r => parseInt(r.hour));
      
      // If current hour is far from typical hours (>6 hours away)
      const isUnusual = typicalHours.every(hour => {
        const diff = Math.abs(hour - currentHour);
        return Math.min(diff, 24 - diff) > 6;
      });

      return isUnusual;
    } catch (error) {
      console.error('Unusual time detection error:', error);
      return false;
    }
  }

  /**
   * Detect multiple different accounts from same IP
   */
  private async detectMultipleAccounts(ip: string): Promise<boolean> {
    try {
      const result = await query(
        `SELECT COUNT(DISTINCT user_id) as user_count
         FROM login_attempts
         WHERE ip_address = $1
         AND created_at > NOW() - INTERVAL '1 hour'`,
        [ip]
      );

      const userCount = parseInt(result.rows[0]?.user_count || '0');
      return userCount > 5; // More than 5 different users from same IP in 1 hour
    } catch (error) {
      console.error('Multiple accounts detection error:', error);
      return false;
    }
  }

  /**
   * Detect sudden spike in failed login attempts
   */
  private async detectFailureSpike(email: string): Promise<boolean> {
    try {
      const result = await query(
        `SELECT COUNT(*) as failure_count
         FROM login_attempts
         WHERE email = $1 AND success = false
         AND created_at > NOW() - INTERVAL '5 minutes'`,
        [email]
      );

      const failureCount = parseInt(result.rows[0]?.failure_count || '0');
      return failureCount > 3; // More than 3 failures in 5 minutes
    } catch (error) {
      console.error('Failure spike detection error:', error);
      return false;
    }
  }

  /**
   * Detect credential stuffing attack pattern
   * (Many different emails attempted from same IP)
   */
  private async detectCredentialStuffing(ip: string): Promise<boolean> {
    try {
      const result = await query(
        `SELECT COUNT(DISTINCT email) as email_count,
                COUNT(*) as total_attempts
         FROM login_attempts
         WHERE ip_address = $1
         AND created_at > NOW() - INTERVAL '10 minutes'`,
        [ip]
      );

      const emailCount = parseInt(result.rows[0]?.email_count || '0');
      const totalAttempts = parseInt(result.rows[0]?.total_attempts || '0');

      // Many different emails in short time = credential stuffing
      return emailCount > 10 || totalAttempts > 20;
    } catch (error) {
      console.error('Credential stuffing detection error:', error);
      return false;
    }
  }

  /**
   * Helper: Extract browser from user agent
   */
  private extractBrowser(userAgent: string): string {
    if (userAgent.includes('Chrome')) return 'Chrome';
    if (userAgent.includes('Firefox')) return 'Firefox';
    if (userAgent.includes('Safari')) return 'Safari';
    if (userAgent.includes('Edge')) return 'Edge';
    return 'Unknown';
  }

  /**
   * Helper: Extract OS from user agent
   */
  private extractOS(userAgent: string): string {
    if (userAgent.includes('Windows')) return 'Windows';
    if (userAgent.includes('Mac')) return 'Mac';
    if (userAgent.includes('Linux')) return 'Linux';
    if (userAgent.includes('Android')) return 'Android';
    if (userAgent.includes('iOS')) return 'iOS';
    return 'Unknown';
  }
}

// Singleton
let anomalyService: AnomalyService | null = null;

export function getAnomalyService(): AnomalyService {
  if (!anomalyService) {
    anomalyService = new AnomalyService();
  }
  return anomalyService;
}

