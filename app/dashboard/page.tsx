/**
 * Dashboard Page
 * 
 * Protected page - requires authentication
 * Simple example dashboard showing user info
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function DashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = async () => {
    try {
      const response = await fetch('/api/auth/session');
      const data = await response.json();

      if (!data.success) {
        router.push('/login');
        return;
      }

      setSession(data.data);
    } catch (err) {
      router.push('/login');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      // Get CSRF token first
      const csrfRes = await fetch('/api/auth/csrf-token');
      const csrfData = await csrfRes.json();

      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfData.data.token,
        },
      });

      router.push('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-sm text-gray-500 font-light">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gray-900 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
                </svg>
              </div>
              <h1 className="text-lg font-semibold text-gray-900">Pontus</h1>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-all duration-200"
            >
              Sign out
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-8">
          <h2 className="text-3xl font-semibold text-gray-900 mb-2 tracking-tight">Welcome back</h2>
          <p className="text-sm text-gray-500 font-light">You're successfully signed in to your account</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-8 mb-6 shadow-sm hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Session Information</h3>
            <span className="px-3 py-1 bg-green-50 text-green-700 text-xs font-medium rounded-full border border-green-200">Active</span>
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-6">
            <dl className="space-y-4 text-sm">
              <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                <dt className="text-gray-500 font-light">Email</dt>
                <dd className="text-gray-900 font-medium">{session?.user.email}</dd>
              </div>
              <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                <dt className="text-gray-500 font-light">Email Verified</dt>
                <dd className="text-gray-900 font-medium">{session?.user.email_verified ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                <dt className="text-gray-500 font-light">2FA Enabled</dt>
                <dd className="text-gray-900 font-medium">{session?.user.totp_enabled ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                <dt className="text-gray-500 font-light">Trusted Device</dt>
                <dd className="text-gray-900 font-medium">{session?.device.trusted ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex justify-between items-center">
                <dt className="text-gray-500 font-light">Session Expires</dt>
                <dd className="text-gray-900 font-medium">{new Date(session?.expires_at).toLocaleString()}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-8 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Security Features</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-gray-200 rounded-xl p-6 hover:border-gray-900 transition-colors duration-200 group">
              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-gray-900 transition-colors duration-200">
                <svg className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                </svg>
              </div>
              <h4 className="font-semibold text-gray-900 mb-2 text-sm">WebAuthn / Passkeys</h4>
              <p className="text-xs text-gray-500 font-light leading-relaxed">Use Face ID, Touch ID, or security keys for passwordless authentication</p>
            </div>
            <div className="border border-gray-200 rounded-xl p-6 hover:border-gray-900 transition-colors duration-200 group">
              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-gray-900 transition-colors duration-200">
                <svg className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h4 className="font-semibold text-gray-900 mb-2 text-sm">Magic Links</h4>
              <p className="text-xs text-gray-500 font-light leading-relaxed">Secure email-based authentication with time-limited tokens</p>
            </div>
            <div className="border border-gray-200 rounded-xl p-6 hover:border-gray-900 transition-colors duration-200 group">
              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-gray-900 transition-colors duration-200">
                <svg className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h4 className="font-semibold text-gray-900 mb-2 text-sm">Risk Assessment</h4>
              <p className="text-xs text-gray-500 font-light leading-relaxed">Real-time security checks and device fingerprinting</p>
            </div>
            <div className="border border-gray-200 rounded-xl p-6 hover:border-gray-900 transition-colors duration-200 group">
              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-gray-900 transition-colors duration-200">
                <svg className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h4 className="font-semibold text-gray-900 mb-2 text-sm">Rate Limiting</h4>
              <p className="text-xs text-gray-500 font-light leading-relaxed">Protection against brute-force attacks</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

