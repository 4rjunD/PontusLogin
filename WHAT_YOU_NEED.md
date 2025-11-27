# What You Need to Provide - Quick Reference

This document lists everything you need to provide to run the Pontus authentication system.

## 🚀 Immediate Needs (To Run Locally)

### 1. PostgreSQL Database ✅ Simple

**What**: PostgreSQL database server

**How to get it**:
```bash
# macOS
brew install postgresql@14
brew services start postgresql@14

# Ubuntu/Debian
sudo apt-get install postgresql
```

**What to provide in `.env`**:
```bash
DATABASE_URL=postgresql://postgres:@localhost:5432/pontus_auth
```

**Cost**: FREE (self-hosted)

---

### 2. Redis Server ✅ Simple

**What**: Redis for caching and rate limiting

**How to get it**:
```bash
# macOS
brew install redis
brew services start redis

# Ubuntu/Debian
sudo apt-get install redis-server
```

**What to provide in `.env`**:
```bash
REDIS_URL=redis://localhost:6379
```

**Cost**: FREE (self-hosted)

---

### 3. SMTP Email Credentials ⚠️ Requires Account

**What**: Email service for sending magic links and alerts

**Option A: Gmail (Easiest for testing)**

1. Go to https://myaccount.google.com/apppasswords
2. Enable 2-Step Verification
3. Generate App Password
4. Use 16-character password

**What to provide in `.env`**:
```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=xxxx-xxxx-xxxx-xxxx  # App password
EMAIL_FROM=Pontus <your-email@gmail.com>
```

**Limitations**: 
- Gmail: 500 emails/day
- For production, use dedicated service

**Option B: SendGrid (Recommended for production)**

1. Sign up at https://sendgrid.com
2. Free tier: 100 emails/day forever
3. Create API key

**What to provide in `.env`**:
```bash
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASSWORD=SG.xxxxxxxxxxxxxxxxxxxxx  # SendGrid API key
EMAIL_FROM=Pontus <noreply@yourdomain.com>
```

**Cost**: 
- Free tier: 100 emails/day
- Paid: $19.95/month for 50k emails

---

### 4. ~~Cloudflare Turnstile Keys~~ ✅ NOT NEEDED ANYMORE!

**What**: Bot protection / CAPTCHA alternative

**NEW APPROACH**: I've replaced this with **advanced local bot detection**:
- ✅ No external API required
- ✅ No sign-up needed
- ✅ No domain required
- ✅ More secure (multi-layered detection)
- ✅ Better privacy (all local)
- ✅ Free forever (no limits)

The system now uses:
- Advanced device fingerprinting
- Behavioral analysis (mouse, keyboard, timing)
- JavaScript execution proof
- User agent analysis
- Velocity tracking
- Multiple honeypot techniques

**You can skip this entirely!** See [NO_EXTERNAL_APIS.md](./NO_EXTERNAL_APIS.md) for details.

**Optional**: If you still want Cloudflare Turnstile as an extra layer, you can add it later, but it's not required.

---

### 5. Session Secrets ✅ Generated Locally

**What**: Random strings for cryptographic security

**How to generate**:
```bash
# Generate SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate COOKIE_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**What to provide in `.env`**:
```bash
SESSION_SECRET=<paste-first-output>
COOKIE_SECRET=<paste-second-output>
```

**Important**: NEVER share these secrets or commit them to git!

**Cost**: FREE

---

## 📋 Summary Checklist

Before running `npm run dev`, make sure you have:

- [x] **PostgreSQL** installed and running
- [x] **Redis** installed and running  
- [x] **SMTP credentials** (Gmail or SendGrid)
- [x] ~~**Turnstile keys**~~ **NOT NEEDED** ✅ 
- [x] **Session secrets** generated
- [x] **`.env` file** created and filled

## 🔧 Complete `.env` Template

```bash
# Database
DATABASE_URL=postgresql://postgres:@localhost:5432/pontus_auth

# Redis
REDIS_URL=redis://localhost:6379

# Session Security (generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
SESSION_SECRET=<your-generated-secret-1>
COOKIE_SECRET=<your-generated-secret-2>

# WebAuthn
RP_ID=localhost
RP_NAME=Pontus
RP_ORIGIN=http://localhost:3000

# Email - PROVIDE YOUR SMTP CREDENTIALS
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<your-email@gmail.com>
SMTP_PASSWORD=<your-app-password>
EMAIL_FROM=Pontus <your-email@gmail.com>

# Bot Detection (NO EXTERNAL APIs NEEDED!)
# Optional: Add Cloudflare Turnstile if you want
# TURNSTILE_SITE_KEY=optional
# TURNSTILE_SECRET_KEY=optional

# Application
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Optional (defaults are fine)
RATE_LIMIT_MAX_ATTEMPTS=5
RATE_LIMIT_WINDOW_MS=900000
SESSION_MAX_AGE=3600
SESSION_REMEMBER_MAX_AGE=2592000
MAGIC_LINK_EXPIRY=600
RISK_SCORE_THRESHOLD_MEDIUM=30
RISK_SCORE_THRESHOLD_HIGH=60
```

## 🚀 Quick Start Commands

Once you have everything:

```bash
# Install dependencies
npm install

# Create .env file
cp .env.example .env
# (Then edit .env with your values)

# Run database migration
npm run db:migrate

# Start development server
npm run dev
```

Visit: http://localhost:3000

## 💰 Cost Summary

| Item | Development | Production |
|------|------------|------------|
| **PostgreSQL** | FREE (self-hosted) | $20-200/month (AWS RDS, etc.) |
| **Redis** | FREE (self-hosted) | $15-100/month (AWS ElastiCache, etc.) |
| **SMTP** | FREE (Gmail, 500/day) | $20-50/month (SendGrid, 40k-100k emails) |
| **Turnstile** | FREE (1M requests/month) | FREE (1M requests/month) |
| **Server** | FREE (localhost) | $10-200/month (Vercel, AWS, etc.) |
| **Domain** | FREE (localhost) | $10-15/year |
| **SSL Cert** | N/A | FREE (Let's Encrypt) |

**Total for Development**: FREE (just your time)

**Total for Production**: ~$75-400/month (depending on scale)

## 🆘 Need Help?

### Getting SMTP Credentials

**Problem**: "I don't have SMTP credentials"

**Solutions**:
1. **Gmail**: Use your personal Gmail with App Password (easiest, free)
2. **SendGrid**: Sign up for free tier (100 emails/day)
3. **Mailgun**: Similar to SendGrid
4. **AWS SES**: Very cheap ($0.10 per 1000 emails)

### Getting Turnstile Keys

**Problem**: "I don't have Cloudflare account"

**Solution**: 
1. Go to https://dash.cloudflare.com/sign-up
2. Sign up (FREE, no credit card required)
3. Follow steps above to create Turnstile site
4. Takes 5 minutes

### Database Issues

**Problem**: "PostgreSQL won't start"

**Solution**:
```bash
# macOS
brew services restart postgresql@14

# Ubuntu
sudo systemctl restart postgresql
```

**Problem**: "Cannot connect to database"

**Solution**: Check your `DATABASE_URL` matches your PostgreSQL setup. Default PostgreSQL user is usually `postgres` with no password on localhost.

### Redis Issues

**Problem**: "Redis not running"

**Solution**:
```bash
# Check if running
redis-cli ping  # Should return "PONG"

# Start Redis
brew services start redis  # macOS
sudo systemctl start redis  # Linux
```

## 📞 Still Stuck?

1. Check [SETUP_GUIDE.md](./SETUP_GUIDE.md) for detailed instructions
2. Check [README.md](./README.md) for full documentation
3. Review error messages in terminal
4. Check browser console (F12)

---

## 🎯 Next Steps

After providing everything above:

1. ✅ Get system running locally
2. ✅ Test login flow
3. ✅ Test magic links
4. ✅ Test WebAuthn (if you have Touch ID/Windows Hello)
5. ✅ Review security features
6. ✅ Customize for your needs
7. ✅ Deploy to production

Good luck! 🚀

