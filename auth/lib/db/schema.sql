-- Pontus Authentication System Database Schema
-- PostgreSQL 14+
-- 
-- Security Considerations:
-- - All sensitive data is properly indexed for performance
-- - Timestamps use timezone-aware types
-- - Foreign keys maintain referential integrity
-- - Appropriate constraints prevent data inconsistencies

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    email_verified BOOLEAN DEFAULT FALSE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login_at TIMESTAMP WITH TIME ZONE,
    
    -- Security flags
    is_locked BOOLEAN DEFAULT FALSE,
    locked_until TIMESTAMP WITH TIME ZONE,
    failed_login_attempts INTEGER DEFAULT 0,
    
    -- Two-factor authentication
    totp_secret TEXT, -- Encrypted TOTP secret
    totp_enabled BOOLEAN DEFAULT FALSE,
    
    -- Recovery codes (array of hashed codes)
    recovery_codes TEXT[],
    
    -- User preferences
    require_webauthn BOOLEAN DEFAULT FALSE,
    
    -- Indexes
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_last_login ON users(last_login_at);

-- WebAuthn Credentials table
CREATE TABLE IF NOT EXISTS webauthn_credentials (
    id TEXT PRIMARY KEY, -- Base64url encoded credential ID
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Credential data
    public_key TEXT NOT NULL, -- Base64 encoded public key
    counter BIGINT DEFAULT 0, -- Signature counter for replay protection
    
    -- Credential metadata
    credential_type VARCHAR(20) NOT NULL CHECK (credential_type IN ('platform', 'cross-platform')),
    transports TEXT[], -- ['usb', 'nfc', 'ble', 'internal']
    
    -- User-friendly naming
    device_name VARCHAR(100) NOT NULL,
    
    -- Lifecycle
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_used_at TIMESTAMP WITH TIME ZONE,
    
    -- Security flags
    backup_eligible BOOLEAN DEFAULT FALSE,
    backup_state BOOLEAN DEFAULT FALSE
);

CREATE INDEX idx_webauthn_user_id ON webauthn_credentials(user_id);
CREATE INDEX idx_webauthn_last_used ON webauthn_credentials(last_used_at);

-- Device Fingerprints table
CREATE TABLE IF NOT EXISTS device_fingerprints (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Fingerprint components
    fingerprint_hash VARCHAR(64) NOT NULL, -- SHA-256 hash
    
    -- Metadata
    user_agent TEXT NOT NULL,
    ip_address INET NOT NULL,
    
    -- Trust scoring
    first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    successful_logins INTEGER DEFAULT 0,
    failed_logins INTEGER DEFAULT 0,
    is_trusted BOOLEAN DEFAULT FALSE,
    
    -- Geo context (optional)
    country_code VARCHAR(2),
    city VARCHAR(100)
);

CREATE INDEX idx_device_fingerprint_hash ON device_fingerprints(fingerprint_hash);
CREATE INDEX idx_device_user_id ON device_fingerprints(user_id);
CREATE INDEX idx_device_ip ON device_fingerprints(ip_address);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES device_fingerprints(id) ON DELETE CASCADE,
    
    -- Session lifecycle
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Device context (captured at session creation)
    ip_address INET NOT NULL,
    user_agent TEXT NOT NULL,
    
    -- Session flags
    is_remember_me BOOLEAN DEFAULT FALSE,
    requires_step_up BOOLEAN DEFAULT FALSE,
    
    -- Risk context
    risk_score INTEGER DEFAULT 0,
    trusted_device BOOLEAN DEFAULT FALSE,
    
    CONSTRAINT valid_risk_score CHECK (risk_score >= 0 AND risk_score <= 100)
);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX idx_sessions_device_id ON sessions(device_id);

-- Magic Link Tokens table
CREATE TABLE IF NOT EXISTS magic_link_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    
    token_hash VARCHAR(64) NOT NULL, -- SHA-256 hash of token
    
    -- Lifecycle
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    
    -- Context
    ip_address INET NOT NULL,
    user_agent TEXT NOT NULL,
    
    -- Security
    max_uses INTEGER DEFAULT 1,
    use_count INTEGER DEFAULT 0
);

CREATE INDEX idx_magic_link_token_hash ON magic_link_tokens(token_hash);
CREATE INDEX idx_magic_link_user_id ON magic_link_tokens(user_id);
CREATE INDEX idx_magic_link_expires_at ON magic_link_tokens(expires_at);

-- Login Attempts table (audit trail)
CREATE TABLE IF NOT EXISTS login_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    email VARCHAR(255) NOT NULL,
    
    -- Attempt metadata
    attempt_type VARCHAR(20) NOT NULL CHECK (attempt_type IN ('webauthn', 'magic_link', 'totp')),
    success BOOLEAN NOT NULL,
    failure_reason TEXT,
    
    -- Context
    ip_address INET NOT NULL,
    user_agent TEXT NOT NULL,
    device_fingerprint_id UUID REFERENCES device_fingerprints(id) ON DELETE SET NULL,
    
    -- Risk
    risk_score INTEGER DEFAULT 0,
    captcha_solved BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_risk_score CHECK (risk_score >= 0 AND risk_score <= 100)
);

CREATE INDEX idx_login_attempts_user_id ON login_attempts(user_id);
CREATE INDEX idx_login_attempts_email ON login_attempts(email);
CREATE INDEX idx_login_attempts_ip ON login_attempts(ip_address);
CREATE INDEX idx_login_attempts_created_at ON login_attempts(created_at);

-- Login Alerts table
CREATE TABLE IF NOT EXISTS login_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    alert_type VARCHAR(30) NOT NULL CHECK (alert_type IN (
        'new_device',
        'totp_enabled',
        'totp_disabled',
        'webauthn_added',
        'webauthn_removed',
        'password_changed',
        'suspicious_login'
    )),
    
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    email_sent BOOLEAN DEFAULT FALSE,
    
    -- Context
    triggered_by_ip INET,
    device_info TEXT,
    
    -- Additional metadata as JSON
    metadata JSONB
);

CREATE INDEX idx_login_alerts_user_id ON login_alerts(user_id);
CREATE INDEX idx_login_alerts_sent_at ON login_alerts(sent_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to clean up expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS void AS $$
BEGIN
    DELETE FROM sessions WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to clean up expired magic links
CREATE OR REPLACE FUNCTION cleanup_expired_magic_links()
RETURNS void AS $$
BEGIN
    DELETE FROM magic_link_tokens WHERE expires_at < NOW() AND (used_at IS NOT NULL OR use_count >= max_uses);
END;
$$ LANGUAGE plpgsql;

-- Function to cleanup old login attempts (keep last 90 days)
CREATE OR REPLACE FUNCTION cleanup_old_login_attempts()
RETURNS void AS $$
BEGIN
    DELETE FROM login_attempts WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON TABLE users IS 'Core user accounts with security flags and 2FA configuration';
COMMENT ON TABLE webauthn_credentials IS 'FIDO2/WebAuthn credentials (passkeys, security keys)';
COMMENT ON TABLE device_fingerprints IS 'Device fingerprints for risk assessment and device recognition';
COMMENT ON TABLE sessions IS 'Active user sessions with risk context';
COMMENT ON TABLE magic_link_tokens IS 'Short-lived tokens for email-based authentication';
COMMENT ON TABLE login_attempts IS 'Audit trail of all authentication attempts';
COMMENT ON TABLE login_alerts IS 'Security notifications sent to users';

