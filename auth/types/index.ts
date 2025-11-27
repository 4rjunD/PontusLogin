/**
 * Core TypeScript types for Pontus Authentication System
 * 
 * Security-first type definitions with clear documentation
 * of security implications for each field.
 */

/**
 * User entity
 * Represents a user account in the system
 */
export interface User {
  id: string;
  email: string;
  email_verified: boolean;
  password_hash: string | null; // Bcrypt hash (null for passwordless users)
  created_at: Date;
  updated_at: Date;
  last_login_at: Date | null;
  
  // Security flags
  is_locked: boolean;
  locked_until: Date | null;
  failed_login_attempts: number;
  
  // 2FA configuration
  totp_secret: string | null;
  totp_enabled: boolean;
  
  // Recovery codes (hashed with Argon2id)
  recovery_codes: string[] | null;
  
  // User preferences
  require_webauthn: boolean; // If true, user MUST use WebAuthn to login
}

/**
 * Session entity
 * Represents an authenticated session
 * Sessions are short-lived and bound to a specific device
 */
export interface Session {
  id: string;
  user_id: string;
  device_id: string;
  
  // Session lifecycle
  created_at: Date;
  expires_at: Date;
  last_activity_at: Date;
  
  // Device context (captured at session creation)
  ip_address: string;
  user_agent: string;
  
  // Session flags
  is_remember_me: boolean; // Extended session duration
  requires_step_up: boolean; // Requires re-auth for sensitive operations
  
  // Risk context
  risk_score: number;
  trusted_device: boolean;
}

/**
 * WebAuthn Credential
 * Represents a registered FIDO2 authenticator (passkey, security key, etc.)
 */
export interface WebAuthnCredential {
  id: string; // Base64url encoded credential ID
  user_id: string;
  
  // Credential data
  public_key: string; // Base64 encoded public key
  counter: number; // Signature counter for replay protection
  
  // Credential metadata
  credential_type: 'platform' | 'cross-platform'; // Touch ID vs YubiKey
  transports: AuthenticatorTransport[]; // ['usb', 'nfc', 'ble', 'internal']
  
  // User-friendly naming
  device_name: string; // e.g., "MacBook Pro Touch ID"
  
  // Lifecycle
  created_at: Date;
  last_used_at: Date | null;
  
  // Security
  backup_eligible: boolean;
  backup_state: boolean;
}

export type AuthenticatorTransport = 'usb' | 'nfc' | 'ble' | 'internal';

/**
 * Device Fingerprint
 * Simple fingerprint for device recognition (not for auth, just for risk scoring)
 */
export interface DeviceFingerprint {
  id: string;
  user_id: string | null; // Null before first login
  
  // Fingerprint components
  fingerprint_hash: string; // Hash of (user_agent + canvas + webgl + timezone + screen)
  
  // Metadata
  user_agent: string;
  ip_address: string;
  
  // Trust scoring
  first_seen_at: Date;
  last_seen_at: Date;
  successful_logins: number;
  failed_logins: number;
  is_trusted: boolean;
  
  // Geo context (optional, can be derived from IP)
  country_code: string | null;
  city: string | null;
}

/**
 * Magic Link Token
 * Short-lived token for email-based authentication
 */
export interface MagicLinkToken {
  id: string;
  user_id: string;
  email: string;
  
  token_hash: string; // Hashed token (we never store plaintext)
  
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  
  // Context
  ip_address: string;
  user_agent: string;
  
  // Security
  max_uses: number; // Usually 1
  use_count: number;
}

/**
 * Login Attempt Log
 * Audit trail for all authentication attempts
 */
export interface LoginAttempt {
  id: string;
  user_id: string | null; // Null if user doesn't exist
  email: string;
  
  // Attempt metadata
  attempt_type: 'webauthn' | 'magic_link' | 'totp';
  success: boolean;
  failure_reason: string | null;
  
  // Context
  ip_address: string;
  user_agent: string;
  device_fingerprint_id: string | null;
  
  // Risk
  risk_score: number;
  captcha_solved: boolean;
  
  created_at: Date;
}

/**
 * Login Alert
 * Notifications sent to users for security events
 */
export interface LoginAlert {
  id: string;
  user_id: string;
  
  alert_type: 'new_device' | 'totp_enabled' | 'totp_disabled' | 'webauthn_added' | 'webauthn_removed' | 'password_changed' | 'suspicious_login';
  
  sent_at: Date;
  email_sent: boolean;
  
  // Context
  triggered_by_ip: string;
  device_info: string;
  
  metadata: Record<string, any>;
}

/**
 * Rate Limit Entry
 * Stored in Redis for fast access
 */
export interface RateLimitEntry {
  key: string; // 'ip:1.2.3.4' or 'email:user@example.com'
  attempts: number;
  window_start: number; // Unix timestamp
  blocked_until: number | null; // Unix timestamp
}

/**
 * Risk Assessment Result
 * Computed for each login attempt
 */
export interface RiskAssessment {
  score: number; // 0-100
  level: 'low' | 'medium' | 'high' | 'critical';
  
  factors: {
    new_device: boolean;
    new_location: boolean;
    high_failure_rate: boolean;
    suspicious_ip: boolean;
    velocity_abuse: boolean;
    user_agent_mismatch: boolean;
  };
  
  actions: {
    require_captcha: boolean;
    require_step_up_auth: boolean;
    block_login: boolean;
    alert_user: boolean;
  };
}

/**
 * API Request Context
 * Extracted from incoming HTTP requests
 */
export interface RequestContext {
  ip: string;
  user_agent: string;
  device_fingerprint: string | null;
  csrf_token: string | null;
  captcha_token: string | null;
  honeypot: string | null; // Should always be empty
}

/**
 * Auth Service Response Types
 */
export interface AuthResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface LoginCheckResponse {
  user_exists: boolean;
  user_id?: string;
  available_methods?: ('password' | 'webauthn' | 'magic_link' | 'totp')[];
  webauthn_credentials?: Array<{
    id: string;
    device_name: string;
  }>;
  requires_captcha?: boolean;
  risk_score?: number;
}

export interface SessionInfo {
  session_id: string;
  user: {
    id: string;
    email: string;
    email_verified: boolean;
    totp_enabled: boolean;
    require_webauthn: boolean;
  };
  device: {
    id: string;
    trusted: boolean;
  };
  expires_at: Date;
  requires_step_up: boolean;
}

/**
 * Configuration Types
 */
export interface AuthConfig {
  database: {
    url: string;
  };
  redis: {
    url: string;
  };
  session: {
    secret: string;
    maxAge: number;
    rememberMaxAge: number;
  };
  cookie: {
    secret: string;
    name: string;
  };
  webauthn: {
    rpId: string;
    rpName: string;
    rpOrigin: string;
  };
  email: {
    smtp: {
      host: string;
      port: number;
      secure: boolean;
      auth: {
        user: string;
        pass: string;
      };
    };
    from: string;
  };
  turnstile: {
    siteKey: string;
    secretKey: string;
  };
  rateLimit: {
    maxAttempts: number;
    windowMs: number;
  };
  magicLink: {
    expirySeconds: number;
  };
  risk: {
    mediumThreshold: number;
    highThreshold: number;
  };
}

