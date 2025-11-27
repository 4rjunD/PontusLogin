# Pontus Authentication System

Enterprise-grade authentication system for Pontus, a high-risk fintech platform specializing in AI-driven cross-border payments and routing.

## 🔐 Security-First Architecture

This authentication system is built with **maximum security** in mind for handling financial transactions. It implements multiple layers of defense against modern threats including:

- ✅ **Phishing-resistant authentication** (WebAuthn/FIDO2 passkeys)
- ✅ **Passwordless authentication** (magic links)
- ✅ **Multi-factor authentication** (TOTP support)
- ✅ **Real-time risk assessment** with device fingerprinting
- ✅ **Rate limiting & bot protection** (Cloudflare Turnstile)
- ✅ **CSRF protection** on all state-changing requests
- ✅ **Security event notifications** via email
- ✅ **Session management** with secure HttpOnly cookies
- ✅ **Anti-deepfake design** (no face/voice recognition)

## 📋 Table of Contents

- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Environment Setup](#environment-setup)
- [Database Setup](#database-setup)
- [Running the Application](#running-the-application)
- [Architecture Overview](#architecture-overview)
- [Security Features](#security-features)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Deployment Checklist](#deployment-checklist)
- [What You Need to Provide](#what-you-need-to-provide)

## 🛠 Tech Stack

### Backend
- **Next.js 14** (App Router) - Modern React framework with built-in API routes
- **TypeScript** - Type-safe development
- **PostgreSQL** - Relational database for user data
- **Redis** - High-speed caching for rate limiting and tokens

### Authentication
- **@simplewebauthn** - WebAuthn/FIDO2 implementation
- **Argon2id** - Password hashing (if you add password auth later)
- **Speakeasy** - TOTP 2FA support
- **Nodemailer** - Email delivery

### Security
- **Cloudflare Turnstile** - Bot protection
- **CSRF tokens** - Cross-site request forgery prevention
- **Rate limiting** - Brute-force protection
- **Device fingerprinting** - Risk assessment

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18+ 
- **PostgreSQL** 14+
- **Redis** 6+
- **SMTP server** credentials (Gmail, SendGrid, etc.)
- **Cloudflare Turnstile** account (free tier available)

### Installation

```bash
# Clone or navigate to project directory
cd /Users/r1shi_y/Downloads/PontusLoginSystem

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your actual values
nano .env  # or use your preferred editor
```

## 🔧 Environment Setup

### Required Environment Variables

Edit your `.env` file with the following:

```bash
# Database
DATABASE_URL=postgresql://username:password@localhost:5432/pontus_auth

# Redis
REDIS_URL=redis://localhost:6379

# Session Security (generate strong random strings!)
SESSION_SECRET=your-long-random-session-secret-min-32-chars
COOKIE_SECRET=your-long-random-cookie-secret-min-32-chars

# WebAuthn Configuration
RP_ID=localhost  # Use your domain in production (e.g., "pontus.app")
RP_NAME=Pontus
RP_ORIGIN=http://localhost:3000  # Use https://pontus.app in production

# Email/SMTP Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=noreply@pontus.app
SMTP_PASSWORD=your-app-specific-password
EMAIL_FROM=Pontus Security <noreply@pontus.app>

# Cloudflare Turnstile
TURNSTILE_SITE_KEY=your-turnstile-site-key
TURNSTILE_SECRET_KEY=your-turnstile-secret-key

# Application
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Generating Secure Secrets

```bash
# Generate SESSION_SECRET and COOKIE_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 💾 Database Setup

### Create Database

```bash
# Create PostgreSQL database
createdb pontus_auth

# Or using psql
psql -U postgres -c "CREATE DATABASE pontus_auth;"
```

### Run Migrations

```bash
# Apply database schema
npm run db:migrate
```

This will create all necessary tables:
- `users` - User accounts
- `webauthn_credentials` - Passkeys/security keys
- `sessions` - Active user sessions
- `device_fingerprints` - Device trust tracking
- `magic_link_tokens` - Email authentication tokens
- `login_attempts` - Audit trail
- `login_alerts` - Security notifications

## ▶️ Running the Application

### Development Mode

```bash
# Start development server
npm run dev
```

Visit: http://localhost:3000

### Production Mode

```bash
# Build for production
npm run build

# Start production server
npm start
```

### Run Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test

# Run tests with coverage
npm run test:ci
```

## 🏗 Architecture Overview

### Folder Structure

```
PontusLoginSystem/
├── auth/                          # Authentication module
│   ├── components/                # React components
│   │   ├── EmailStep.tsx
│   │   ├── AuthMethodStep.tsx
│   │   └── MagicLinkSent.tsx
│   ├── lib/                       # Core business logic
│   │   ├── db/                    # Database layer
│   │   │   ├── schema.sql
│   │   │   ├── migrate.js
│   │   │   └── index.ts
│   │   ├── services/              # Business logic services
│   │   │   ├── user.service.ts
│   │   │   ├── session.service.ts
│   │   │   ├── webauthn.service.ts
│   │   │   ├── magic-link.service.ts
│   │   │   ├── rate-limit.service.ts
│   │   │   ├── risk.service.ts
│   │   │   ├── email.service.ts
│   │   │   ├── captcha.service.ts
│   │   │   └── alert.service.ts
│   │   ├── middleware/            # Security middleware
│   │   │   ├── csrf.ts
│   │   │   └── request-context.ts
│   │   ├── utils/                 # Utility functions
│   │   │   ├── crypto.ts
│   │   │   ├── validation.ts
│   │   │   └── api-response.ts
│   │   ├── config.ts              # Configuration loader
│   │   └── redis.ts               # Redis client
│   └── types/                     # TypeScript types
│       └── index.ts
├── app/                           # Next.js App Router
│   ├── api/auth/                  # API routes
│   │   ├── check-email/
│   │   ├── webauthn/
│   │   ├── magic-link/
│   │   ├── logout/
│   │   ├── session/
│   │   └── ...
│   ├── login/                     # Login page
│   ├── verify-magic-link/         # Magic link handler
│   └── dashboard/                 # Protected page example
├── tests/                         # Test files
└── README.md                      # This file
```

### Authentication Flow

#### 1. Email-First Login Flow

```
User enters email
     ↓
Backend checks if user exists
     ↓
Returns available auth methods
     ↓
User chooses method:
  - WebAuthn (passkey) → Browser authenticator → Login
  - Magic Link → Email sent → Click link → Login
```

#### 2. Risk Assessment

Every login attempt is scored based on:
- New vs known device (device fingerprinting)
- IP reputation and location
- Failed login history
- Login velocity (multiple IPs in short time)
- User agent consistency

Risk actions:
- **Low (0-29)**: Allow without friction
- **Medium (30-59)**: Require CAPTCHA
- **High (60-89)**: Require step-up auth (additional verification)
- **Critical (90-100)**: Block login, alert user

## 🔒 Security Features (10 Layers!)

### 1. WebAuthn / Passkeys (Primary Method)

**Why**: Phishing-resistant, no passwords to steal, bound to origin.

- Platform authenticators: Touch ID, Face ID, Windows Hello
- Cross-platform authenticators: YubiKey, Google Titan
- Cryptographic authentication (public-key)
- Counter-based replay protection

### 2. Magic Links (Secondary Method)

**Why**: Passwordless, user-friendly, time-limited.

- Secure token generation (32-byte random)
- Token hashing (never store plaintext)
- 10-minute expiration
- One-time use enforcement
- IP/user-agent context validation (optional)

### 3. Rate Limiting

**Protection against**: Brute-force attacks, credential stuffing.

- IP-based limiting
- Email-based limiting
- Progressive backoff (5min → 15min → 1hr → 4hr → 12hr → 24hr)
- Redis-backed for speed
- Configurable thresholds

### 4. CAPTCHA Integration

**Protection against**: Bots, automated attacks.

- Cloudflare Turnstile (privacy-friendly)
- Only shown when risk is elevated
- Not required for every login

### 5. Device Fingerprinting

**Used for**: Risk assessment, device recognition.

- Simple hash of browser/device characteristics
- Not used for authentication (only risk scoring)
- Helps identify trusted vs new devices

### 6. CSRF Protection

**Protection against**: Cross-site request forgery.

- Double-submit cookie pattern
- Required on all state-changing requests
- Timing-safe token comparison

### 7. Session Security

- HttpOnly cookies (JavaScript cannot access)
- Secure flag (HTTPS only in production)
- SameSite=Strict (CSRF protection)
- Short-lived access sessions (1 hour default)
- Remember me option (30 days)
- Session invalidation on security events

### 8. Email Alerts

Users receive notifications for:
- New device login
- Passkey added/removed
- 2FA enabled/disabled
- Suspicious login attempts

### 9. Anti-Deepfake Design

**Key principle**: No face or voice recognition.

- WebAuthn is possession-based (device + biometric/PIN locally)
- Multi-factor: Something you have (device) + something you are/know
- Secure account recovery with email + TOTP + recovery codes

### 10. Proof-of-Work Challenges (NEW!)

**Protection against**: Mass automated attacks, DDoS, credential stuffing at scale.

- Cryptographic puzzles (similar to Bitcoin mining, but lighter)
- Difficulty adjusts based on risk score
- Forces computational work for each attempt
- Makes large-scale attacks economically infeasible
- Low risk: ~16 hashes, High risk: ~4096 hashes

### 11. Anomaly Detection (NEW!)

**Protection against**: Account takeover, impossible travel, credential stuffing.

- **Impossible travel**: Login from distant locations too quickly
- **User agent switching**: Sudden browser/OS changes
- **Unusual time patterns**: Login at atypical hours
- **Multiple accounts**: Too many users from same IP
- **Failure spikes**: Sudden increase in failed attempts
- **Credential stuffing**: Mass email testing from one IP
- Auto-blocks when anomaly score ≥ 70

### 12. Request Signatures (NEW!)

**Protection against**: Replay attacks, request tampering, MITM.

- Cryptographic HMAC signatures on sensitive requests
- Timestamp validation (prevents old requests)
- One-time use (prevents replay)
- Similar to AWS Signature V4
- Each signature can only be used once

## 📡 API Documentation

### Authentication Endpoints

#### POST `/api/auth/check-email`
Check if user exists and get available auth methods.

**Request:**
```json
{
  "email": "user@example.com",
  "website": ""  // Honeypot field, leave empty
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user_exists": true,
    "user_id": "uuid",
    "available_methods": ["webauthn", "magic_link"],
    "webauthn_credentials": [
      { "id": "credential-id", "device_name": "MacBook Pro Touch ID" }
    ],
    "requires_captcha": false,
    "risk_score": 15
  }
}
```

#### POST `/api/auth/webauthn/auth-options`
Get WebAuthn authentication options.

**Request:**
```json
{
  "email": "user@example.com"
}
```

#### POST `/api/auth/webauthn/auth-verify`
Verify WebAuthn response and create session.

**Request:**
```json
{
  "response": { /* WebAuthn response */ },
  "expectedChallenge": "challenge-string",
  "rememberMe": true,
  "captchaToken": "optional-turnstile-token"
}
```

#### POST `/api/auth/magic-link/send`
Send magic link to user's email.

**Request:**
```json
{
  "email": "user@example.com",
  "captchaToken": "optional-turnstile-token"
}
```

#### POST `/api/auth/magic-link/verify`
Verify magic link token and create session.

**Request:**
```json
{
  "token": "magic-link-token",
  "rememberMe": true
}
```

#### POST `/api/auth/logout`
Logout current session. Requires CSRF token.

**Headers:**
```
X-CSRF-Token: csrf-token
```

#### GET `/api/auth/session`
Get current session information.

**Response:**
```json
{
  "success": true,
  "data": {
    "session_id": "uuid",
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "email_verified": true,
      "totp_enabled": false
    },
    "device": {
      "id": "uuid",
      "trusted": true
    },
    "expires_at": "2024-01-01T12:00:00Z",
    "requires_step_up": false
  }
}
```

## 🧪 Testing

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- rate-limit.test.ts

# Run with coverage
npm run test:ci
```

### Test Coverage

Tests included for:
- ✅ Rate limiting logic
- ✅ Input validation
- ✅ Cryptographic utilities
- ✅ Token generation
- ✅ Email validation
- ✅ Honeypot detection

## 🚀 Deployment Checklist

Before deploying to production:

### Security
- [ ] Generate strong SESSION_SECRET and COOKIE_SECRET (32+ chars)
- [ ] Enable HTTPS and set `NODE_ENV=production`
- [ ] Update `RP_ORIGIN` and `RP_ID` to production domain
- [ ] Enable HSTS header (configured in `next.config.js`)
- [ ] Review and tighten CSP policy if needed
- [ ] Set up firewall rules for PostgreSQL and Redis

### Infrastructure
- [ ] Set up PostgreSQL with backups
- [ ] Set up Redis with persistence
- [ ] Configure SMTP with production credentials
- [ ] Set up Cloudflare Turnstile for production domain
- [ ] Set up monitoring (Sentry, DataDog, etc.)
- [ ] Set up log aggregation

### Database
- [ ] Run migrations on production database
- [ ] Set up automated backups
- [ ] Set up connection pooling if needed

### Email
- [ ] Configure SPF, DKIM, DMARC records
- [ ] Warm up IP address if using dedicated IP
- [ ] Test email deliverability

### Monitoring
- [ ] Set up uptime monitoring
- [ ] Set up error tracking
- [ ] Set up performance monitoring
- [ ] Set up security alerts

### Testing
- [ ] Test WebAuthn on production domain
- [ ] Test magic links with real email
- [ ] Test rate limiting
- [ ] Test CAPTCHA flow
- [ ] Load test critical endpoints

## ❓ What You Need to Provide

To run this system, you need:

### 1. Database Credentials
- PostgreSQL connection string
- Redis connection string

**Setup PostgreSQL:**
```bash
# Install PostgreSQL (Mac)
brew install postgresql
brew services start postgresql

# Create database
createdb pontus_auth
```

**Setup Redis:**
```bash
# Install Redis (Mac)
brew install redis
brew services start redis
```

### 2. SMTP Credentials

**Option 1: Gmail (Development)**
1. Enable 2FA on Gmail account
2. Generate App Password: https://myaccount.google.com/apppasswords
3. Use in `.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
```

**Option 2: SendGrid (Production)**
1. Sign up at https://sendgrid.com
2. Create API key
3. Use in `.env`:
```
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASSWORD=your-sendgrid-api-key
```

### 3. Cloudflare Turnstile Keys

1. Go to https://dash.cloudflare.com/
2. Select "Turnstile" from sidebar
3. Create a new site
4. Copy Site Key and Secret Key to `.env`

**Free tier includes:**
- 1 million requests/month
- Invisible challenges
- No Cloudflare branding

### 4. Domain Configuration (Production)

For WebAuthn to work properly:
- Must use HTTPS in production
- `RP_ID` must match your domain
- `RP_ORIGIN` must be the full HTTPS URL

Example production config:
```
RP_ID=pontus.app
RP_ORIGIN=https://pontus.app
```

## 📚 Additional Resources

### WebAuthn
- [WebAuthn Guide](https://webauthn.guide/)
- [FIDO Alliance](https://fidoalliance.org/)
- [Passkeys.dev](https://passkeys.dev/)

### Security Best Practices
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [NIST Digital Identity Guidelines](https://pages.nist.gov/800-63-3/)

### Libraries Used
- [@simplewebauthn/server](https://simplewebauthn.dev/)
- [Argon2](https://github.com/ranisalt/node-argon2)
- [Speakeasy](https://github.com/speakeasyjs/speakeasy)

## 🤝 Support

If you encounter issues:

1. Check the `.env` file is configured correctly
2. Ensure PostgreSQL and Redis are running
3. Check the logs for detailed error messages
4. Verify SMTP credentials are valid
5. Test Turnstile keys on the correct domain

## 📄 License

This is a proprietary authentication system for Pontus. All rights reserved.

---

Built with security in mind for high-risk fintech applications. 🔒

