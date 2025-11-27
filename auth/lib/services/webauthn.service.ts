/**
 * WebAuthn Service
 * 
 * Implements FIDO2/WebAuthn authentication (passkeys)
 * - Supports platform authenticators (Touch ID, Face ID, Windows Hello)
 * - Supports cross-platform authenticators (YubiKey, etc.)
 * - Registration and authentication ceremonies
 * - Credential management
 * 
 * Security: WebAuthn provides strong, phishing-resistant authentication
 * using public-key cryptography bound to the origin.
 */

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  VerifiedRegistrationResponse,
  VerifiedAuthenticationResponse,
} from '@simplewebauthn/server';
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from '@simplewebauthn/types';

import { query } from '../db';
import { getConfig } from '../config';
import { getRedis } from '../redis';
import { WebAuthnCredential, User } from '../../types';
import { deviceNameSchema } from '../utils/validation';

export class WebAuthnService {
  private config = getConfig();
  private redis = getRedis();

  /**
   * Generate registration options for a new credential
   * User must be authenticated to register a new passkey
   */
  async generateRegistrationOptions(params: {
    userId: string;
    email: string;
    authenticatorType?: 'platform' | 'cross-platform';
  }) {
    const { userId, email, authenticatorType } = params;

    // Get user's existing credentials to exclude them
    const existingCredentials = await this.getUserCredentials(userId);

    const options = await generateRegistrationOptions({
      rpName: this.config.webauthn.rpName,
      rpID: this.config.webauthn.rpId,
      userID: userId,
      userName: email,
      userDisplayName: email,
      
      // Timeout: 5 minutes
      timeout: 300000,
      
      // Prevent re-registration of existing credentials
      excludeCredentials: existingCredentials.map(cred => ({
        id: Buffer.from(cred.id, 'base64url'),
        type: 'public-key',
        transports: cred.transports as AuthenticatorTransportFuture[],
      })),
      
      // Authenticator selection criteria
      authenticatorSelection: {
        // Require user verification (PIN, biometric, etc.)
        userVerification: 'required',
        
        // Prefer platform authenticators (Touch ID) but allow cross-platform (YubiKey)
        authenticatorAttachment: authenticatorType === 'platform' 
          ? 'platform' 
          : authenticatorType === 'cross-platform'
          ? 'cross-platform'
          : undefined,
        
        // Require resident key (credential stored on authenticator)
        residentKey: 'required',
      },
      
      // Attestation: 'none' for privacy, 'direct' if you need to verify authenticator model
      attestationType: 'none',
    });

    // Store challenge in Redis (5 minute expiry)
    await this.redis.setex(
      `webauthn:challenge:${userId}:registration`,
      300,
      options.challenge
    );

    return options;
  }

  /**
   * Verify and store a new credential registration
   */
  async verifyRegistration(params: {
    userId: string;
    response: RegistrationResponseJSON;
    deviceName: string;
  }): Promise<WebAuthnCredential> {
    const { userId, response, deviceName } = params;

    // Validate device name
    const validatedDeviceName = deviceNameSchema.parse(deviceName);

    // Retrieve challenge from Redis
    const expectedChallenge = await this.redis.get(
      `webauthn:challenge:${userId}:registration`
    );

    if (!expectedChallenge) {
      throw new Error('Challenge expired or not found. Please try again.');
    }

    // Verify the registration response
    let verification: VerifiedRegistrationResponse;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: this.config.webauthn.rpOrigin,
        expectedRPID: this.config.webauthn.rpId,
        requireUserVerification: true,
      });
    } catch (error: any) {
      throw new Error(`Registration verification failed: ${error.message}`);
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw new Error('Registration verification failed');
    }

    const { credentialID, credentialPublicKey, counter, credentialDeviceType, credentialBackedUp } = 
      verification.registrationInfo;

    // Store credential in database
    const credentialIdBase64 = Buffer.from(credentialID).toString('base64url');
    const publicKeyBase64 = Buffer.from(credentialPublicKey).toString('base64');

    const result = await query<WebAuthnCredential>(
      `INSERT INTO webauthn_credentials 
       (id, user_id, public_key, counter, credential_type, transports, device_name, backup_eligible, backup_state)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        credentialIdBase64,
        userId,
        publicKeyBase64,
        counter,
        credentialDeviceType === 'singleDevice' ? 'platform' : 'cross-platform',
        response.response.transports || [],
        validatedDeviceName,
        credentialBackedUp,
        credentialBackedUp,
      ]
    );

    // Clean up challenge
    await this.redis.del(`webauthn:challenge:${userId}:registration`);

    return result.rows[0];
  }

  /**
   * Generate authentication options for login
   */
  async generateAuthenticationOptions(params: {
    email?: string;
    allowCredentials?: string[];
  }) {
    const { email, allowCredentials } = params;

    // If email provided, get user's credentials
    let credentials: WebAuthnCredential[] = [];
    if (email) {
      const user = await this.getUserByEmail(email);
      if (user) {
        credentials = await this.getUserCredentials(user.id);
      }
    }

    // If specific credentials provided, filter to those
    if (allowCredentials && allowCredentials.length > 0) {
      credentials = credentials.filter(c => allowCredentials.includes(c.id));
    }

    const options = await generateAuthenticationOptions({
      rpID: this.config.webauthn.rpId,
      timeout: 300000, // 5 minutes
      
      // If we have credentials, specify them (more secure, faster)
      // Otherwise, allow any credential (discoverable/resident credentials)
      allowCredentials: credentials.length > 0 
        ? credentials.map(cred => ({
            id: Buffer.from(cred.id, 'base64url'),
            type: 'public-key',
            transports: cred.transports as AuthenticatorTransportFuture[],
          }))
        : [],
      
      userVerification: 'required',
    });

    // Store challenge in Redis (5 minute expiry)
    // Use a unique key that doesn't require knowing the user yet
    const challengeKey = `webauthn:challenge:${options.challenge}:authentication`;
    await this.redis.setex(challengeKey, 300, email || 'unknown');

    return options;
  }

  /**
   * Verify authentication response and return user
   */
  async verifyAuthentication(params: {
    response: AuthenticationResponseJSON;
    expectedChallenge: string;
  }): Promise<{ user: User; credential: WebAuthnCredential }> {
    const { response, expectedChallenge } = params;

    // Retrieve challenge metadata from Redis
    const challengeKey = `webauthn:challenge:${expectedChallenge}:authentication`;
    const challengeData = await this.redis.get(challengeKey);

    if (!challengeData) {
      throw new Error('Challenge expired or not found. Please try again.');
    }

    // Get credential from database
    const credentialId = Buffer.from(response.id, 'base64url').toString('base64url');
    const credential = await this.getCredential(credentialId);

    if (!credential) {
      throw new Error('Credential not found');
    }

    // Get user
    const user = await this.getUserById(credential.user_id);
    if (!user) {
      throw new Error('User not found');
    }

    // Verify the authentication response
    let verification: VerifiedAuthenticationResponse;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: this.config.webauthn.rpOrigin,
        expectedRPID: this.config.webauthn.rpId,
        authenticator: {
          credentialID: Buffer.from(credential.id, 'base64url'),
          credentialPublicKey: Buffer.from(credential.public_key, 'base64'),
          counter: credential.counter,
          transports: credential.transports as AuthenticatorTransportFuture[],
        },
        requireUserVerification: true,
      });
    } catch (error: any) {
      throw new Error(`Authentication verification failed: ${error.message}`);
    }

    if (!verification.verified) {
      throw new Error('Authentication verification failed');
    }

    // Update credential counter (prevents replay attacks)
    await this.updateCredentialCounter(credential.id, verification.authenticationInfo.newCounter);

    // Update last used timestamp
    await query(
      `UPDATE webauthn_credentials SET last_used_at = NOW() WHERE id = $1`,
      [credential.id]
    );

    // Clean up challenge
    await this.redis.del(challengeKey);

    return { user, credential };
  }

  /**
   * Get user's WebAuthn credentials
   */
  async getUserCredentials(userId: string): Promise<WebAuthnCredential[]> {
    const result = await query<WebAuthnCredential>(
      `SELECT * FROM webauthn_credentials 
       WHERE user_id = $1 
       ORDER BY created_at DESC`,
      [userId]
    );

    return result.rows;
  }

  /**
   * Get specific credential
   */
  async getCredential(credentialId: string): Promise<WebAuthnCredential | null> {
    const result = await query<WebAuthnCredential>(
      `SELECT * FROM webauthn_credentials WHERE id = $1`,
      [credentialId]
    );

    return result.rows[0] || null;
  }

  /**
   * Remove a credential
   */
  async removeCredential(credentialId: string, userId: string): Promise<void> {
    // Verify credential belongs to user
    const credential = await this.getCredential(credentialId);
    if (!credential || credential.user_id !== userId) {
      throw new Error('Credential not found or unauthorized');
    }

    await query(
      `DELETE FROM webauthn_credentials WHERE id = $1`,
      [credentialId]
    );
  }

  /**
   * Update credential counter (replay protection)
   */
  private async updateCredentialCounter(credentialId: string, newCounter: number): Promise<void> {
    await query(
      `UPDATE webauthn_credentials 
       SET counter = $1 
       WHERE id = $2`,
      [newCounter, credentialId]
    );
  }

  /**
   * Rename a credential
   */
  async renameCredential(credentialId: string, userId: string, newName: string): Promise<void> {
    const validatedName = deviceNameSchema.parse(newName);
    
    // Verify credential belongs to user
    const credential = await this.getCredential(credentialId);
    if (!credential || credential.user_id !== userId) {
      throw new Error('Credential not found or unauthorized');
    }

    await query(
      `UPDATE webauthn_credentials 
       SET device_name = $1 
       WHERE id = $2`,
      [validatedName, credentialId]
    );
  }

  /**
   * Helper: Get user by email
   */
  private async getUserByEmail(email: string): Promise<User | null> {
    const result = await query<User>(
      `SELECT * FROM users WHERE email = $1`,
      [email.toLowerCase()]
    );
    return result.rows[0] || null;
  }

  /**
   * Helper: Get user by ID
   */
  private async getUserById(userId: string): Promise<User | null> {
    const result = await query<User>(
      `SELECT * FROM users WHERE id = $1`,
      [userId]
    );
    return result.rows[0] || null;
  }
}

// Singleton instance
let webAuthnService: WebAuthnService | null = null;

export function getWebAuthnService(): WebAuthnService {
  if (!webAuthnService) {
    webAuthnService = new WebAuthnService();
  }
  return webAuthnService;
}

