# Auth Module Documentation

## Overview

The `auth/` module is a self-contained authentication system designed for maximum security in high-risk fintech applications.

## Directory Structure

```
auth/
├── components/          # React UI components
├── lib/
│   ├── db/             # Database layer
│   ├── services/       # Business logic
│   ├── middleware/     # Security middleware
│   ├── utils/          # Utility functions
│   ├── config.ts       # Configuration
│   └── redis.ts        # Redis client
└── types/              # TypeScript types
```

## Services

### UserService (`user.service.ts`)

Manages user accounts and authentication methods.

**Key Methods:**
- `getUserByEmail(email)` - Retrieve user by email
- `createUser(email)` - Create new user
- `enableTOTP(userId)` - Enable 2FA
- `verifyTOTP(userId, code)` - Verify TOTP code
- `recordLoginAttempt(...)` - Audit trail
- `lockAccount(userId)` - Temporarily lock account
- `generateRecoveryCodes(userId)` - Generate backup codes

### WebAuthnService (`webauthn.service.ts`)

Implements FIDO2/WebAuthn passkey authentication.

**Key Methods:**
- `generateRegistrationOptions(...)` - Start passkey registration
- `verifyRegistration(...)` - Complete passkey registration
- `generateAuthenticationOptions(...)` - Start passkey authentication
- `verifyAuthentication(...)` - Complete passkey authentication
- `getUserCredentials(userId)` - List user's passkeys
- `removeCredential(credentialId)` - Remove passkey

**Security Features:**
- Origin validation
- Counter-based replay protection
- User verification required
- Resident keys (discoverable credentials)

### SessionService (`session.service.ts`)

Manages user sessions with secure cookies.

**Key Methods:**
- `createSession(...)` - Create new session
- `validateSession(cookieHeader)` - Validate and retrieve session
- `invalidateSession(sessionId)` - Logout
- `invalidateAllUserSessions(userId)` - Logout all devices
- `requireStepUp(sessionId)` - Mark session as requiring re-auth

**Security Features:**
- HttpOnly cookies
- Secure flag (production)
- SameSite=Strict
- HMAC-signed session IDs
- Automatic expiration

### MagicLinkService (`magic-link.service.ts`)

Implements email-based passwordless authentication.

**Key Methods:**
- `sendMagicLink(...)` - Generate and send magic link
- `verifyMagicLink(...)` - Verify token and authenticate
- `cleanupExpiredTokens()` - Remove old tokens

**Security Features:**
- Secure token generation (32 bytes)
- Token hashing (SHA-256)
- Time-limited (10 minutes default)
- One-time use enforcement
- Context validation (IP, user agent)

### RateLimitService (`rate-limit.service.ts`)

Protects against brute-force attacks.

**Key Methods:**
- `checkRateLimit(identifier)` - Check if allowed
- `recordAttempt(identifier)` - Record failed attempt
- `resetRateLimit(identifier)` - Reset after success
- `recordBlockWithBackoff(identifier)` - Progressive blocking

**Features:**
- IP-based limiting
- Email-based limiting
- Sliding window
- Progressive backoff
- Redis-backed

### RiskService (`risk.service.ts`)

Assesses risk for each login attempt.

**Key Methods:**
- `assessRisk(...)` - Calculate risk score (0-100)
- `getOrCreateDeviceFingerprint(...)` - Track devices
- `trustDevice(deviceId)` - Mark device as trusted
- `recordSuccessfulLogin(...)` - Update device reputation

**Risk Factors:**
- New device (20 points)
- New location (15 points)
- High failure rate (20 points)
- Suspicious IP (25 points)
- Velocity abuse (15 points)
- User agent mismatch (10 points)

**Actions:**
- Require CAPTCHA (score >= 30)
- Require step-up auth (score >= 60)
- Block login (score >= 90)
- Alert user (score >= 60)

### EmailService (`email.service.ts`)

Sends transactional emails.

**Key Methods:**
- `sendMagicLink(...)` - Send magic link email
- `sendNewDeviceAlert(...)` - Alert for new device
- `sendSecurityAlert(...)` - Alert for security changes

**Email Types:**
- Magic link authentication
- New device login alerts
- 2FA enabled/disabled
- Passkey added/removed
- Suspicious login attempts

### CaptchaService (`captcha.service.ts`)

Integrates Cloudflare Turnstile for bot protection.

**Key Methods:**
- `verifyCaptcha(token, ip)` - Verify CAPTCHA response
- `getSiteKey()` - Get public site key for frontend

### AlertService (`alert.service.ts`)

Manages security notifications.

**Key Methods:**
- `sendAlert(...)` - Send security alert
- `getUserAlerts(userId)` - Get alert history

**Alert Types:**
- `new_device` - New device login
- `totp_enabled` - 2FA enabled
- `totp_disabled` - 2FA disabled
- `webauthn_added` - Passkey added
- `webauthn_removed` - Passkey removed
- `suspicious_login` - High-risk login

## Security Middleware

### CSRF Protection (`middleware/csrf.ts`)

Double-submit cookie pattern for CSRF protection.

**Functions:**
- `generateCSRFToken()` - Generate new token
- `createCSRFCookie(token)` - Create cookie
- `validateCSRFToken(...)` - Verify token
- `verifyCSRF(request)` - Middleware helper

**Usage:**
1. GET `/api/auth/csrf-token` to obtain token
2. Include token in header: `X-CSRF-Token: token`
3. Server validates on POST/PUT/DELETE/PATCH

### Request Context (`middleware/request-context.ts`)

Extracts security-relevant information from requests.

**Functions:**
- `extractRequestContext(request)` - Get IP, user agent, etc.
- `checkHoneypot(body)` - Verify honeypot field is empty

**Extracted Data:**
- IP address (with proxy support)
- User agent (sanitized)
- Device fingerprint
- CSRF token
- CAPTCHA token
- Honeypot field

## Utilities

### Crypto Utils (`utils/crypto.ts`)

Cryptographic operations.

**Key Functions:**
- `generateSecureToken()` - Random token (hex)
- `generateUrlSafeToken()` - URL-safe random token
- `sha256(data)` - Hash with SHA-256
- `hashPassword(password)` - Argon2id hash
- `verifyPassword(hash, password)` - Verify Argon2id hash
- `encrypt(text, key)` - AES-256-GCM encryption
- `decrypt(encrypted, key)` - AES-256-GCM decryption
- `generateRecoveryCodes()` - Generate backup codes
- `timingSafeEqual(a, b)` - Timing-safe comparison

### Validation Utils (`utils/validation.ts`)

Input validation and sanitization.

**Key Functions:**
- `validateEmail(email)` - Validate and normalize email
- `isValidIP(ip)` - Validate IP address
- `sanitizeUserAgent(ua)` - Remove control characters
- `isHoneypotClean(value)` - Check honeypot field
- `isValidCSRFToken(token)` - Validate CSRF token format
- `isDisposableEmail(email)` - Check for disposable email

### API Response Utils (`utils/api-response.ts`)

Standardized API responses.

**Functions:**
- `successResponse(data, status)` - Success response
- `errorResponse(code, message, status)` - Error response
- `addHeaders(response, headers)` - Add headers
- `setCookies(response, cookies)` - Set cookies

## Types (`types/index.ts`)

Comprehensive TypeScript types for all entities:

- `User` - User account
- `Session` - User session
- `WebAuthnCredential` - Passkey/security key
- `DeviceFingerprint` - Device info
- `MagicLinkToken` - Magic link token
- `LoginAttempt` - Login attempt record
- `LoginAlert` - Security alert
- `RiskAssessment` - Risk score result
- `AuthConfig` - Configuration
- And more...

## Configuration (`config.ts`)

Centralized configuration loaded from environment variables.

**Configuration Sections:**
- Database connection
- Redis connection
- Session settings
- Cookie settings
- WebAuthn settings
- Email/SMTP settings
- Turnstile settings
- Rate limiting settings
- Risk scoring thresholds

**Validation:**
- Checks for required environment variables
- Validates secret lengths (32+ chars)
- Provides helpful error messages

## Database Layer (`db/`)

### Schema (`db/schema.sql`)

PostgreSQL schema with:
- UUID primary keys
- Timezone-aware timestamps
- Appropriate indexes
- Foreign key constraints
- Check constraints
- Trigger functions
- Cleanup functions

### Database Client (`db/index.ts`)

PostgreSQL connection pool with:
- Lazy initialization
- Error handling
- Query logging (slow queries)
- Transaction support
- Health checks

**Functions:**
- `getPool()` - Get connection pool
- `query(text, params)` - Execute query
- `transaction(callback)` - Execute transaction
- `healthCheck()` - Check connectivity

## Redis Client (`redis.ts`)

Redis connection with:
- Lazy initialization
- Error handling
- Health checks

**Functions:**
- `getRedis()` - Get Redis client
- `closeRedis()` - Close connection
- `healthCheckRedis()` - Check connectivity

## Security Considerations

### Key Security Principles

1. **Defense in Depth**: Multiple layers of security
2. **Least Privilege**: Minimal permissions granted
3. **Fail Secure**: Errors result in denial, not access
4. **Audit Trail**: All authentication attempts logged
5. **Principle of Least Astonishment**: Clear, predictable behavior

### Security Decisions Explained

**Why WebAuthn?**
- Phishing-resistant (origin-bound)
- No passwords to steal
- Hardware-backed security
- Biometric option (local only)

**Why Magic Links over Passwords?**
- No password to forget/reuse
- Time-limited
- One-time use
- Easier for users

**Why Device Fingerprinting?**
- Risk assessment only (not for auth)
- Helps detect suspicious patterns
- Simple, privacy-conscious approach

**Why Rate Limiting?**
- Prevents brute-force attacks
- Prevents credential stuffing
- Prevents resource exhaustion

**Why CSRF Protection?**
- Prevents unauthorized actions
- Required for financial applications
- Standard security practice

**Why Email Alerts?**
- User awareness of account activity
- Early warning of compromise
- Regulatory compliance

### What We Don't Do (And Why)

**No SMS 2FA**
- Vulnerable to SIM swapping
- Not recommended by NIST
- Telco security issues

**No Face/Voice Recognition**
- Vulnerable to deepfakes
- Privacy concerns
- Complexity vs benefit

**No Security Questions**
- Easily guessable
- Social engineering risk
- Not cryptographically secure

**No Long-Lived API Keys**
- Theft risk
- Hard to rotate
- Sessions are better

## Extension Points

### Adding Password Authentication

If you need passwords:

1. Add password field to User table
2. Use `hashPassword()` and `verifyPassword()` from crypto utils
3. Add password reset flow with magic links
4. Enforce strong password requirements
5. Require TOTP 2FA when using passwords

### Adding OAuth/Social Login

If you need social login:

1. Add OAuth provider tables
2. Implement OAuth flow (use Passport.js or similar)
3. Link OAuth accounts to users
4. Still require WebAuthn for sensitive operations
5. Send alerts for new OAuth connection

### Adding Biometric Authentication

DO NOT add face/voice recognition.

If you need biometrics:
- Use WebAuthn with platform authenticators
- Biometrics are processed locally by OS
- Server only sees cryptographic proof
- This is the correct approach

## Monitoring & Alerts

### What to Monitor

1. **Failed login rate** - Spike indicates attack
2. **Rate limit hits** - IP hitting limits frequently
3. **Risk score distribution** - Shift to high risk
4. **Session creation rate** - Unusual patterns
5. **Email delivery rate** - Magic links not sending
6. **Database/Redis health** - Connection issues
7. **API response times** - Performance degradation

### Recommended Alerts

- Failed login rate > 10/minute
- Rate limit blocks > 100/hour
- Average risk score > 40
- Email delivery failure > 5%
- Database connection failures
- Redis connection failures
- API p95 latency > 1 second

## Compliance Considerations

### GDPR

- ✅ User data minimization
- ✅ Right to access (login history API)
- ✅ Right to deletion (cascade deletes)
- ✅ Consent for email alerts
- ✅ Data encryption at rest/transit

### PCI DSS

- ✅ Strong access control
- ✅ Audit trails
- ✅ Secure sessions
- ✅ MFA support
- ✅ Regular security testing

### SOC 2

- ✅ Access control
- ✅ Logging & monitoring
- ✅ Change management
- ✅ Risk assessment
- ✅ Incident response (alerts)

---

For questions or security concerns, review the main [README.md](../README.md) or consult with a security professional.

