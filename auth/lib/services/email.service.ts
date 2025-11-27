/**
 * Email Service
 * 
 * Handles sending transactional emails:
 * - Magic link authentication emails
 * - Login alerts
 * - Security notifications
 */

import { Resend } from 'resend';
import { getConfig } from '../config';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export class EmailService {
  private config = getConfig();
  private resend: Resend;

  constructor() {
    this.resend = new Resend(process.env.RESEND_API_KEY);
  }

  /**
   * Send an email
   */
  async sendEmail(options: EmailOptions): Promise<void> {
    try {
      // Note: Resend's click tracking can't be disabled per-email via API
      // It's configured at the domain level in Resend dashboard
      // For localhost development, users should copy the plain text link
      await this.resend.emails.send({
        from: this.config.email.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
        tags: [
          {
            name: 'category',
            value: 'authentication',
          },
        ],
        headers: {
          'X-Entity-Ref-ID': `pontus-${Date.now()}`,
          'List-Unsubscribe': '<mailto:no-reply@pontus.com>',
        },
      });
    } catch (error) {
      console.error('Failed to send email:', error);
      throw new Error('Failed to send email');
    }
  }

  /**
   * Send magic link email
   */
  async sendMagicLink(params: {
    email: string;
    magicLink: string;
    expiryMinutes: number;
    ip: string;
    location?: string;
  }): Promise<void> {
    const { email, magicLink, expiryMinutes, ip } = params;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', sans-serif; background-color: #f5f5f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 0;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 8px;">
                  <!-- Header -->
                  <tr>
                    <td style="padding: 40px 40px 30px 40px; text-align: center; border-bottom: 1px solid #e5e5e5;">
                      <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #111111;">Pontus</h1>
                      <p style="margin: 8px 0 0 0; font-size: 14px; color: #666666; font-weight: 400;">Secure Cross-Border Payments</p>
                    </td>
                  </tr>
                  
                  <!-- Content -->
                  <tr>
                    <td style="padding: 40px;">
                      <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 600; color: #111111;">Sign in to your account</h2>
                      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.5; color: #666666;">
                        Click the button below to securely sign in. This link will expire in ${expiryMinutes} minutes.
                      </p>
                      
                      <!-- Button -->
                      <table width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td align="center" style="padding: 16px 0 24px 0;">
                            <a href="${magicLink}" style="display: inline-block; padding: 14px 32px; background-color: #111111; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 15px; font-weight: 500;">Sign In to Pontus</a>
                          </td>
                        </tr>
                      </table>
                      
                      <!-- Alternative Link (in case button doesn't work) -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #fff3cd; border: 2px solid #ffc107; border-radius: 8px; margin-bottom: 24px;">
                        <tr>
                          <td style="padding: 20px;">
                            <p style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: #111111;">
                              If the button doesn't work, use this link:
                            </p>
                            <p style="margin: 0; font-size: 13px; line-height: 1.8; color: #333333; word-break: break-all; background-color: #ffffff; padding: 12px; border-radius: 4px; border: 1px solid #e5e5e5; font-family: monospace;">
                              ${magicLink}
                            </p>
                            <p style="margin: 12px 0 0 0; font-size: 12px; color: #666666; font-style: italic;">
                              Copy and paste the entire link into your browser's address bar.
                            </p>
                          </td>
                        </tr>
                      </table>
                      
                      <!-- Info Box -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; border: 1px solid #e5e5e5; border-radius: 6px; margin-bottom: 24px;">
                        <tr>
                          <td style="padding: 16px;">
                            <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #111111;">Login request details:</p>
                            <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #666666;">
                              IP Address: ${ip}<br>
                              Time: ${new Date().toLocaleString()}<br>
                              Expires: ${expiryMinutes} minutes
                            </p>
                          </td>
                        </tr>
                      </table>
                      
                      <!-- Security Notice -->
                      <p style="margin: 0 0 8px 0; font-size: 13px; color: #666666; line-height: 1.5;">
                        If you didn't request this, you can safely ignore this email.
                      </p>
                      <p style="margin: 0; font-size: 13px; color: #666666; line-height: 1.5;">
                        This link can only be used once for security purposes.
                      </p>
                    </td>
                  </tr>
                  
                  <!-- Footer -->
                  <tr>
                    <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e5e5;">
                      <p style="margin: 0 0 4px 0; font-size: 12px; color: #999999;">
                        © ${new Date().getFullYear()} Pontus. All rights reserved.
                      </p>
                      <p style="margin: 0; font-size: 12px; color: #999999;">
                        This is an automated message. Please do not reply.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `;

    const text = `Sign in to Pontus

IMPORTANT: IF THE BUTTON DOESN'T WORK, USE THIS DIRECT LINK:
${magicLink}

Copy and paste the ENTIRE link above into your browser's address bar.

This link will expire in ${expiryMinutes} minutes.

Login request details:
- IP Address: ${ip}
- Time: ${new Date().toLocaleString()}
- Link expires in: ${expiryMinutes} minutes

If you didn't request this, you can safely ignore this email.

---
© ${new Date().getFullYear()} Pontus - Secure Cross-Border Payments
This is an automated message. Please do not reply.`;

    await this.sendEmail({
      to: email,
      subject: 'Sign in to your Pontus account',
      html,
      text,
    });
  }

  /**
   * Send new device login alert
   */
  async sendNewDeviceAlert(params: {
    email: string;
    deviceInfo: string;
    ip: string;
    location?: string;
    time: Date;
  }): Promise<void> {
    const { email, deviceInfo, ip, time } = params;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', sans-serif; background-color: #f5f5f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 0;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 8px;">
                  <!-- Header -->
                  <tr>
                    <td style="padding: 40px 40px 30px 40px; text-align: center; border-bottom: 1px solid #e5e5e5;">
                      <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #111111;">Pontus</h1>
                      <p style="margin: 8px 0 0 0; font-size: 14px; color: #666666; font-weight: 400;">Security Alert</p>
                    </td>
                  </tr>
                  
                  <!-- Content -->
                  <tr>
                    <td style="padding: 40px;">
                      <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 600; color: #111111;">New device login detected</h2>
                      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.5; color: #666666;">
                        A new device was used to access your Pontus account.
                      </p>
                      
                      <!-- Info Box -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; border: 1px solid #e5e5e5; border-radius: 6px; margin-bottom: 24px;">
                        <tr>
                          <td style="padding: 16px;">
                            <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #111111;">Login details:</p>
                            <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #666666;">
                              Device: ${deviceInfo}<br>
                              IP Address: ${ip}<br>
                              Time: ${time.toLocaleString()}
                            </p>
                          </td>
                        </tr>
                      </table>
                      
                      <p style="margin: 0 0 12px 0; font-size: 15px; font-weight: 600; color: #111111;">
                        Was this you?
                      </p>
                      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.5; color: #666666;">
                        If you recognize this login, no action is needed.
                      </p>
                      <p style="margin: 0 0 8px 0; font-size: 14px; line-height: 1.5; color: #666666;">
                        If you don't recognize this activity, please:
                      </p>
                      <ul style="margin: 0 0 0 20px; padding: 0; font-size: 14px; line-height: 1.8; color: #666666;">
                        <li>Review your active sessions</li>
                        <li>Update your authentication methods</li>
                        <li>Contact support if needed</li>
                      </ul>
                    </td>
                  </tr>
                  
                  <!-- Footer -->
                  <tr>
                    <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e5e5;">
                      <p style="margin: 0 0 4px 0; font-size: 12px; color: #999999;">
                        © ${new Date().getFullYear()} Pontus. All rights reserved.
                      </p>
                      <p style="margin: 0; font-size: 12px; color: #999999;">
                        This is an automated security alert. Please do not reply.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `;

    const text = `New device login detected - Pontus

A new device was used to access your Pontus account.

Login details:
- Device: ${deviceInfo}
- IP Address: ${ip}
- Time: ${time.toLocaleString()}

Was this you?
If you recognize this login, no action is needed.

If you don't recognize this activity, please:
- Review your active sessions
- Update your authentication methods
- Contact support if needed

---
© ${new Date().getFullYear()} Pontus - Secure Cross-Border Payments
This is an automated security alert. Please do not reply.`;

    await this.sendEmail({
      to: email,
      subject: 'New device login - Pontus',
      html,
      text,
    });
  }

  /**
   * Send security event alert (TOTP enabled/disabled, passkey added/removed, etc.)
   */
  async sendSecurityAlert(params: {
    email: string;
    eventType: string;
    eventDescription: string;
    ip: string;
    time: Date;
  }): Promise<void> {
    const { email, eventType, eventDescription, ip, time } = params;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', sans-serif; background-color: #f5f5f5;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 0;">
            <tr>
              <td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 8px;">
                  <!-- Header -->
                  <tr>
                    <td style="padding: 40px 40px 30px 40px; text-align: center; border-bottom: 1px solid #e5e5e5;">
                      <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #111111;">Pontus</h1>
                      <p style="margin: 8px 0 0 0; font-size: 14px; color: #666666; font-weight: 400;">Security Notification</p>
                    </td>
                  </tr>
                  
                  <!-- Content -->
                  <tr>
                    <td style="padding: 40px;">
                      <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 600; color: #111111;">${eventType}</h2>
                      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.5; color: #666666;">
                        ${eventDescription}
                      </p>
                      
                      <!-- Info Box -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f9f9f9; border: 1px solid #e5e5e5; border-radius: 6px; margin-bottom: 24px;">
                        <tr>
                          <td style="padding: 16px;">
                            <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #111111;">Change details:</p>
                            <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #666666;">
                              IP Address: ${ip}<br>
                              Time: ${time.toLocaleString()}
                            </p>
                          </td>
                        </tr>
                      </table>
                      
                      <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #666666;">
                        If you made this change, no action is needed. If you didn't make this change, please contact support immediately.
                      </p>
                    </td>
                  </tr>
                  
                  <!-- Footer -->
                  <tr>
                    <td style="padding: 24px 40px; text-align: center; border-top: 1px solid #e5e5e5;">
                      <p style="margin: 0 0 4px 0; font-size: 12px; color: #999999;">
                        © ${new Date().getFullYear()} Pontus. All rights reserved.
                      </p>
                      <p style="margin: 0; font-size: 12px; color: #999999;">
                        This is an automated security notification. Please do not reply.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `;

    const text = `${eventType} - Pontus

${eventDescription}

Change details:
- IP Address: ${ip}
- Time: ${time.toLocaleString()}

If you made this change, no action is needed. If you didn't make this change, please contact support immediately.

---
© ${new Date().getFullYear()} Pontus - Secure Cross-Border Payments
This is an automated security notification. Please do not reply.`;

    await this.sendEmail({
      to: email,
      subject: `${eventType} - Pontus`,
      html,
      text,
    });
  }

  /**
   * Verify email service connection
   */
  async verifyConnection(): Promise<boolean> {
    try {
      // Resend doesn't need connection verification
      return true;
    } catch (error) {
      console.error('Email service connection failed:', error);
      return false;
    }
  }
}

// Singleton instance
let emailService: EmailService | null = null;

export function getEmailService(): EmailService {
  if (!emailService) {
    emailService = new EmailService();
  }
  return emailService;
}

