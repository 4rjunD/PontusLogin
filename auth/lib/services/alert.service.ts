/**
 * Alert Service
 * 
 * Manages security alerts and notifications to users
 * Sends emails for important security events
 */

import { query } from '../db';
import { getEmailService } from './email.service';
import { getUserService } from './user.service';

type AlertType =
  | 'new_device'
  | 'totp_enabled'
  | 'totp_disabled'
  | 'webauthn_added'
  | 'webauthn_removed'
  | 'password_changed'
  | 'suspicious_login';

export class AlertService {
  private emailService = getEmailService();
  private userService = getUserService();

  /**
   * Send alert to user
   */
  async sendAlert(params: {
    userId: string;
    alertType: AlertType;
    ip: string;
    deviceInfo: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    const { userId, alertType, ip, deviceInfo, metadata } = params;

    // Get user
    const user = await this.userService.getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Store alert in database
    await query(
      `INSERT INTO login_alerts 
       (user_id, alert_type, triggered_by_ip, device_info, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, alertType, ip, deviceInfo, JSON.stringify(metadata || {})]
    );

    // Send email based on alert type
    const now = new Date();

    switch (alertType) {
      case 'new_device':
        await this.emailService.sendNewDeviceAlert({
          email: user.email,
          deviceInfo,
          ip,
          time: now,
        });
        break;

      case 'totp_enabled':
        await this.emailService.sendSecurityAlert({
          email: user.email,
          eventType: 'Two-Factor Authentication Enabled',
          eventDescription: 'TOTP-based two-factor authentication has been enabled for your account.',
          ip,
          time: now,
        });
        break;

      case 'totp_disabled':
        await this.emailService.sendSecurityAlert({
          email: user.email,
          eventType: 'Two-Factor Authentication Disabled',
          eventDescription: 'TOTP-based two-factor authentication has been disabled for your account.',
          ip,
          time: now,
        });
        break;

      case 'webauthn_added':
        await this.emailService.sendSecurityAlert({
          email: user.email,
          eventType: 'Passkey Added',
          eventDescription: `A new passkey has been added to your account: ${metadata?.deviceName || 'Unknown Device'}`,
          ip,
          time: now,
        });
        break;

      case 'webauthn_removed':
        await this.emailService.sendSecurityAlert({
          email: user.email,
          eventType: 'Passkey Removed',
          eventDescription: `A passkey has been removed from your account: ${metadata?.deviceName || 'Unknown Device'}`,
          ip,
          time: now,
        });
        break;

      case 'suspicious_login':
        await this.emailService.sendSecurityAlert({
          email: user.email,
          eventType: 'Suspicious Login Detected',
          eventDescription: 'A login attempt with high risk score was detected on your account.',
          ip,
          time: now,
        });
        break;
    }

    // Mark email as sent
    await query(
      `UPDATE login_alerts 
       SET email_sent = true 
       WHERE user_id = $1 AND alert_type = $2 AND sent_at = (
         SELECT MAX(sent_at) FROM login_alerts WHERE user_id = $1 AND alert_type = $2
       )`,
      [userId, alertType]
    );
  }

  /**
   * Get user's recent alerts
   */
  async getUserAlerts(userId: string, limit: number = 20) {
    const result = await query(
      `SELECT * FROM login_alerts 
       WHERE user_id = $1 
       ORDER BY sent_at DESC 
       LIMIT $2`,
      [userId, limit]
    );

    return result.rows;
  }
}

// Singleton instance
let alertService: AlertService | null = null;

export function getAlertService(): AlertService {
  if (!alertService) {
    alertService = new AlertService();
  }
  return alertService;
}

