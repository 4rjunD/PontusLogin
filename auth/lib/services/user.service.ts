/**
 * User Service
 * 
 * Manages user accounts and authentication methods
 * - User creation and retrieval
 * - TOTP (2FA) management
 * - Account locking/unlocking
 * - Security preferences
 */

import { query, transaction } from '../db';
import { User, LoginAttempt } from '../../types';
import { validateEmail } from '../utils/validation';
import { encrypt, decrypt, generateRecoveryCodes, hashRecoveryCodes, verifyRecoveryCode } from '../utils/crypto';
import { getConfig } from '../config';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import bcrypt from 'bcrypt';

export class UserService {
  private config = getConfig();

  /**
   * Get user by email
   */
  async getUserByEmail(email: string): Promise<User | null> {
    const validation = validateEmail(email);
    if (!validation.valid) {
      return null;
    }

    const result = await query<User>(
      `SELECT * FROM users WHERE email = $1`,
      [validation.email]
    );

    return result.rows[0] || null;
  }

  /**
   * Get user by ID
   */
  async getUserById(id: string): Promise<User | null> {
    const result = await query<User>(
      `SELECT * FROM users WHERE id = $1`,
      [id]
    );

    return result.rows[0] || null;
  }

  /**
   * Create a new user
   * Note: In production, you may want invite-only registration
   */
  async createUser(email: string, password?: string): Promise<User> {
    const validation = validateEmail(email);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid email');
    }

    // Check if user already exists
    const existing = await this.getUserByEmail(validation.email!);
    if (existing) {
      throw new Error('User already exists');
    }

    // Hash password if provided (validation should be done at API level)
    let passwordHash: string | null = null;
    if (password) {
      passwordHash = await bcrypt.hash(password, 12);
    }

    const result = await query<User>(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING *`,
      [validation.email, passwordHash]
    );

    return result.rows[0];
  }

  /**
   * Verify user password
   */
  async verifyPassword(email: string, password: string): Promise<User | null> {
    const user = await this.getUserByEmail(email);
    if (!user || !user.password_hash) {
      return null;
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return null;
    }

    return user;
  }

  /**
   * Update user's last login timestamp
   */
  async updateLastLogin(userId: string): Promise<void> {
    await query(
      `UPDATE users SET last_login_at = NOW() WHERE id = $1`,
      [userId]
    );
  }

  /**
   * Record a login attempt
   */
  async recordLoginAttempt(params: {
    userId?: string;
    email: string;
    attemptType: 'webauthn' | 'magic_link' | 'totp';
    success: boolean;
    failureReason?: string;
    ip: string;
    userAgent: string;
    deviceFingerprintId?: string;
    riskScore: number;
    captchaSolved: boolean;
  }): Promise<void> {
    await query(
      `INSERT INTO login_attempts 
       (user_id, email, attempt_type, success, failure_reason, ip_address, user_agent, device_fingerprint_id, risk_score, captcha_solved)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        params.userId || null,
        params.email,
        params.attemptType,
        params.success,
        params.failureReason || null,
        params.ip,
        params.userAgent,
        params.deviceFingerprintId || null,
        params.riskScore,
        params.captchaSolved,
      ]
    );

    // Update failed attempt counter if failed
    if (!params.success && params.userId) {
      await this.incrementFailedAttempts(params.userId);
    }
  }

  /**
   * Increment failed login attempts counter
   */
  private async incrementFailedAttempts(userId: string): Promise<void> {
    await query(
      `UPDATE users 
       SET failed_login_attempts = failed_login_attempts + 1 
       WHERE id = $1`,
      [userId]
    );

    // Check if account should be locked (5+ failed attempts)
    const user = await this.getUserById(userId);
    if (user && user.failed_login_attempts >= 5) {
      await this.lockAccount(userId, 15); // Lock for 15 minutes
    }
  }

  /**
   * Reset failed login attempts counter
   */
  async resetFailedAttempts(userId: string): Promise<void> {
    await query(
      `UPDATE users 
       SET failed_login_attempts = 0 
       WHERE id = $1`,
      [userId]
    );
  }

  /**
   * Lock user account
   */
  async lockAccount(userId: string, durationMinutes: number): Promise<void> {
    const lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
    
    await query(
      `UPDATE users 
       SET is_locked = true, locked_until = $1 
       WHERE id = $2`,
      [lockedUntil, userId]
    );
  }

  /**
   * Unlock user account
   */
  async unlockAccount(userId: string): Promise<void> {
    await query(
      `UPDATE users 
       SET is_locked = false, locked_until = NULL, failed_login_attempts = 0 
       WHERE id = $1`,
      [userId]
    );
  }

  /**
   * Check if account is locked
   */
  async isAccountLocked(userId: string): Promise<boolean> {
    const user = await this.getUserById(userId);
    if (!user) return false;

    if (user.is_locked) {
      // Check if lock has expired
      if (user.locked_until && user.locked_until < new Date()) {
        await this.unlockAccount(userId);
        return false;
      }
      return true;
    }

    return false;
  }

  /**
   * Enable TOTP (2FA) for user
   * Returns TOTP secret and QR code
   */
  async enableTOTP(userId: string): Promise<{ secret: string; qrCode: string; recoveryCodes: string[] }> {
    const user = await this.getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Generate TOTP secret
    const secret = speakeasy.generateSecret({
      name: `Pontus (${user.email})`,
      issuer: 'Pontus',
      length: 32,
    });

    // Encrypt secret before storing
    const encryptedSecret = encrypt(secret.base32, this.config.session.secret);

    // Generate recovery codes
    const recoveryCodes = generateRecoveryCodes(10);
    const hashedRecoveryCodes = await hashRecoveryCodes(recoveryCodes);

    // Store in database
    await query(
      `UPDATE users 
       SET totp_secret = $1, totp_enabled = false, recovery_codes = $2 
       WHERE id = $3`,
      [encryptedSecret, hashedRecoveryCodes, userId]
    );

    // Generate QR code
    const qrCode = await QRCode.toDataURL(secret.otpauth_url!);

    return {
      secret: secret.base32,
      qrCode,
      recoveryCodes,
    };
  }

  /**
   * Verify TOTP code and complete TOTP setup
   */
  async verifyAndActivateTOTP(userId: string, code: string): Promise<boolean> {
    const user = await this.getUserById(userId);
    if (!user || !user.totp_secret) {
      throw new Error('TOTP not initialized');
    }

    // Decrypt secret
    const secret = decrypt(user.totp_secret, this.config.session.secret);

    // Verify code
    const verified = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token: code,
      window: 2, // Allow 2 time steps before/after for clock drift
    });

    if (verified) {
      // Activate TOTP
      await query(
        `UPDATE users SET totp_enabled = true WHERE id = $1`,
        [userId]
      );
    }

    return verified;
  }

  /**
   * Verify TOTP code during login
   */
  async verifyTOTP(userId: string, code: string): Promise<boolean> {
    const user = await this.getUserById(userId);
    if (!user || !user.totp_enabled || !user.totp_secret) {
      return false;
    }

    // Decrypt secret
    const secret = decrypt(user.totp_secret, this.config.session.secret);

    // Verify code
    return speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token: code,
      window: 2,
    });
  }

  /**
   * Disable TOTP (2FA)
   */
  async disableTOTP(userId: string): Promise<void> {
    await query(
      `UPDATE users 
       SET totp_enabled = false, totp_secret = NULL 
       WHERE id = $1`,
      [userId]
    );
  }

  /**
   * Verify recovery code
   * Returns true if valid, false otherwise
   * Removes used code from database
   */
  async verifyRecoveryCode(userId: string, code: string): Promise<boolean> {
    const user = await this.getUserById(userId);
    if (!user || !user.recovery_codes) {
      return false;
    }

    const index = await verifyRecoveryCode(code, user.recovery_codes);
    if (index === -1) {
      return false;
    }

    // Remove used code
    const updatedCodes = user.recovery_codes.filter((_, i) => i !== index);
    await query(
      `UPDATE users SET recovery_codes = $1 WHERE id = $2`,
      [updatedCodes, userId]
    );

    return true;
  }

  /**
   * Regenerate recovery codes
   */
  async regenerateRecoveryCodes(userId: string): Promise<string[]> {
    const recoveryCodes = generateRecoveryCodes(10);
    const hashedRecoveryCodes = await hashRecoveryCodes(recoveryCodes);

    await query(
      `UPDATE users SET recovery_codes = $1 WHERE id = $2`,
      [hashedRecoveryCodes, userId]
    );

    return recoveryCodes;
  }

  /**
   * Set WebAuthn requirement
   */
  async setWebAuthnRequired(userId: string, required: boolean): Promise<void> {
    await query(
      `UPDATE users SET require_webauthn = $1 WHERE id = $2`,
      [required, userId]
    );
  }

  /**
   * Verify email
   */
  async verifyEmail(userId: string): Promise<void> {
    await query(
      `UPDATE users SET email_verified = true WHERE id = $1`,
      [userId]
    );
  }

  /**
   * Get user's login history
   */
  async getLoginHistory(userId: string, limit: number = 20): Promise<LoginAttempt[]> {
    const result = await query<LoginAttempt>(
      `SELECT * FROM login_attempts 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT $2`,
      [userId, limit]
    );

    return result.rows;
  }
}

// Singleton instance
let userService: UserService | null = null;

export function getUserService(): UserService {
  if (!userService) {
    userService = new UserService();
  }
  return userService;
}

