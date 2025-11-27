# Pontus Authentication System - Setup Guide

This guide will walk you through setting up the Pontus authentication system from scratch.

## Step 1: Install Dependencies

### System Requirements

Install the following on your system:

**macOS:**
```bash
# Install Homebrew if not installed
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js
brew install node

# Install PostgreSQL
brew install postgresql@14
brew services start postgresql@14

# Install Redis
brew install redis
brew services start redis
```

**Ubuntu/Debian:**
```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt-get install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Install Redis
sudo apt-get install redis-server
sudo systemctl start redis
sudo systemctl enable redis
```

### Verify Installations

```bash
node --version    # Should be v18.0.0 or higher
npm --version     # Should be v9.0.0 or higher
psql --version    # Should be v14.0 or higher
redis-cli --version  # Should be v6.0 or higher
```

## Step 2: Install Project Dependencies

```bash
cd /Users/r1shi_y/Downloads/PontusLoginSystem
npm install
```

This will install all required packages including:
- Next.js and React
- TypeScript
- PostgreSQL driver
- Redis client
- WebAuthn libraries
- Security utilities

## Step 3: Set Up PostgreSQL

### Create Database

```bash
# Option 1: Using createdb command
createdb pontus_auth

# Option 2: Using psql
psql -U postgres
> CREATE DATABASE pontus_auth;
> \q
```

### Verify Database

```bash
psql -U postgres -d pontus_auth
> \l  # List databases - you should see pontus_auth
> \q
```

## Step 4: Configure Environment Variables

### Copy Template

```bash
cp .env.example .env
```

### Generate Secrets

```bash
# Generate SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate COOKIE_SECRET  
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Edit .env File

Open `.env` in your editor and fill in:

```bash
# Database (update if different)
DATABASE_URL=postgresql://postgres:@localhost:5432/pontus_auth

# Redis (should work as-is if Redis is on localhost)
REDIS_URL=redis://localhost:6379

# Session & Cookie Security (paste generated secrets)
SESSION_SECRET=<paste-first-generated-secret>
COOKIE_SECRET=<paste-second-generated-secret>

# WebAuthn (keep localhost for development)
RP_ID=localhost
RP_NAME=Pontus
RP_ORIGIN=http://localhost:3000

# Continue with other sections...
```

## Step 5: Set Up Email (SMTP)

### Option A: Gmail (Quick Setup for Testing)

1. Go to your Google Account settings
2. Enable 2-Step Verification
3. Generate App Password:
   - Go to https://myaccount.google.com/apppasswords
   - Select "Mail" and "Other"
   - Copy the generated password

4. Update `.env`:
```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
EMAIL_FROM=Pontus <your-email@gmail.com>
```

### Option B: SendGrid (Recommended for Production)

1. Sign up at https://sendgrid.com (free tier: 100 emails/day)
2. Create API key:
   - Go to Settings > API Keys
   - Create API Key with "Mail Send" permission
   - Copy the key

3. Update `.env`:
```bash
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASSWORD=<your-sendgrid-api-key>
EMAIL_FROM=Pontus <noreply@yourdomain.com>
```

### Test Email Configuration

Create a test file `test-email.js`:

```javascript
const nodemailer = require('nodemailer');
require('dotenv').config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

transporter.sendMail({
  from: process.env.EMAIL_FROM,
  to: 'your-test-email@example.com',
  subject: 'Test Email',
  text: 'If you receive this, email is working!',
}).then(() => {
  console.log('✅ Email sent successfully!');
}).catch(err => {
  console.error('❌ Email failed:', err);
});
```

Run: `node test-email.js`

## Step 6: Set Up Cloudflare Turnstile

### Create Turnstile Site

1. Go to https://dash.cloudflare.com/
2. Click "Turnstile" in the sidebar
3. Click "Add Site"
4. Configure:
   - Site name: "Pontus Dev"
   - Domain: `localhost` (for development)
   - Widget Mode: "Managed" (recommended)
5. Click "Add Site"
6. Copy the Site Key and Secret Key

### Update .env

```bash
TURNSTILE_SITE_KEY=<your-site-key>
TURNSTILE_SECRET_KEY=<your-secret-key>
```

**Note:** For production, create a separate Turnstile site with your production domain.

## Step 7: Run Database Migrations

```bash
npm run db:migrate
```

You should see:
```
🔌 Connecting to PostgreSQL...
✅ Connected to database
📊 Running migration...
✅ Migration completed successfully

📋 Created tables:
   - users
   - webauthn_credentials
   - device_fingerprints
   - sessions
   - magic_link_tokens
   - login_attempts
   - login_alerts
```

### Verify Tables

```bash
psql -U postgres -d pontus_auth
> \dt  # List tables
> \q
```

## Step 8: Start Development Server

```bash
npm run dev
```

You should see:
```
✓ Ready on http://localhost:3000
```

## Step 9: Test the Application

### Open Browser

Navigate to: http://localhost:3000

You should be redirected to the login page.

### Create Test User (Manual)

Since this is a secure system, you'll need to manually create a test user:

```bash
psql -U postgres -d pontus_auth
> INSERT INTO users (email, email_verified) VALUES ('test@example.com', true);
> \q
```

### Test Login Flow

1. **Enter Email**: `test@example.com`
2. **Click "Continue"**
3. **Choose "Email Magic Link"**
4. **Check your email** (or check server logs if using Gmail)
5. **Click the link** in the email
6. **You should be logged in!**

## Step 10: Verify Everything Works

### Check Redis

```bash
redis-cli
> KEYS *
> GET ratelimit:email:test@example.com
> exit
```

### Check Database

```bash
psql -U postgres -d pontus_auth
> SELECT * FROM users;
> SELECT * FROM sessions;
> SELECT * FROM login_attempts;
> \q
```

### Test WebAuthn (Requires HTTPS)

WebAuthn requires HTTPS in production, but localhost works for development.

1. On login page, enter your test email
2. If you have a passkey-capable device (Mac with Touch ID, Windows Hello, etc.)
3. You should see "Continue with Passkey" option
4. However, you need to register a passkey first while logged in

## Common Issues & Solutions

### Issue: "Cannot connect to PostgreSQL"

**Solution:**
```bash
# Check if PostgreSQL is running
brew services list  # macOS
sudo systemctl status postgresql  # Linux

# Start PostgreSQL
brew services start postgresql  # macOS
sudo systemctl start postgresql  # Linux

# Verify connection
psql -U postgres -c "SELECT 1"
```

### Issue: "Cannot connect to Redis"

**Solution:**
```bash
# Check if Redis is running
redis-cli ping  # Should return "PONG"

# Start Redis
brew services start redis  # macOS
sudo systemctl start redis  # Linux
```

### Issue: "Email not sending"

**Solution:**
- Check SMTP credentials are correct
- For Gmail: verify App Password is used (not regular password)
- Check spam folder
- Look at server logs for detailed error

### Issue: "Module not found" errors

**Solution:**
```bash
# Delete node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

### Issue: "WebAuthn not working"

**Solution:**
- Ensure you're on localhost or HTTPS
- Check browser console for errors
- Verify RP_ID matches your domain
- Try a different browser (Chrome/Safari/Edge work best)

## Next Steps

### Test All Features

- ✅ Email login flow
- ✅ Magic link authentication
- ✅ Rate limiting (try failed logins)
- ✅ Session management
- ✅ Email notifications

### Add Your First Passkey

1. Log in with magic link
2. Go to account settings (you'll need to build this page)
3. Click "Add Passkey"
4. Follow browser prompts
5. Test logging in with passkey

### Run Tests

```bash
npm test
```

### Review Documentation

- Read [README.md](./README.md) for full documentation
- Read [auth/README.md](./auth/README.md) for technical details

## Production Deployment

When ready to deploy to production, see the "Deployment Checklist" in [README.md](./README.md).

Key changes needed:
- Generate new secrets
- Use HTTPS
- Update RP_ID and RP_ORIGIN
- Use production SMTP
- Set up monitoring
- Enable HSTS
- Set NODE_ENV=production

## Getting Help

If you're stuck:

1. Check the logs (`npm run dev` output)
2. Check browser console (F12)
3. Verify environment variables
4. Verify services are running (PostgreSQL, Redis)
5. Review the documentation

---

Happy coding! 🚀

