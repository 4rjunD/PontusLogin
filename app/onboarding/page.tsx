/**
 * Onboarding Page
 * 
 * Guides new users through setting up Touch ID/Face ID/Passkey
 * after initial account creation
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { startRegistration } from '@simplewebauthn/browser';

function getDeviceName(): string {
  const ua = navigator.userAgent;
  
  // Detect device type
  if (/iPhone|iPad|iPod/.test(ua)) {
    if (/iPad/.test(ua)) return 'iPad';
    return 'iPhone';
  }
  
  if (/Mac/.test(ua)) {
    return 'Mac';
  }
  
  if (/Android/.test(ua)) {
    return 'Android Device';
  }
  
  if (/Windows/.test(ua)) {
    return 'Windows PC';
  }
  
  if (/Linux/.test(ua)) {
    return 'Linux Device';
  }
  
  return 'Unknown Device';
}

export default function OnboardingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState<'welcome' | 'setup-passkey' | 'complete'>('welcome');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<any>(null);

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
    }
  };

  const handleSetupPasskey = async () => {
    setLoading(true);
    setError('');

    try {
      // Get registration options
      const optionsRes = await fetch('/api/auth/webauthn/register-options', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Ensure cookies are sent
        body: JSON.stringify({}),
      });

      if (!optionsRes.ok) {
        const errorText = await optionsRes.text();
        console.error('Registration options error:', errorText);
        throw new Error(`Failed to get registration options (${optionsRes.status})`);
      }

      const optionsData = await optionsRes.json();
      if (!optionsData.success) {
        throw new Error(optionsData.error?.message || 'Failed to get registration options');
      }

      // Start WebAuthn registration
      const registrationResponse = await startRegistration(optionsData.data);

      // Generate device name based on user agent
      const deviceName = getDeviceName();

      // Verify registration
      const verifyRes = await fetch('/api/auth/webauthn/register-verify', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Ensure cookies are sent
        body: JSON.stringify({
          response: registrationResponse,
          deviceName: deviceName,
          expectedChallenge: optionsData.data.challenge,
        }),
      });

      if (!verifyRes.ok) {
        const errorText = await verifyRes.text();
        console.error('Registration verify error:', errorText);
        throw new Error(`Registration verification failed (${verifyRes.status})`);
      }

      const verifyData = await verifyRes.json();

      if (!verifyData.success) {
        throw new Error(verifyData.error?.message || 'Registration failed');
      }

      setStep('complete');
    } catch (err: any) {
      console.error('Passkey setup error:', err);
      
      let errorMessage = 'Failed to set up passkey.';
      
      if (err.message?.includes('401') || err.message?.includes('unauthorized')) {
        errorMessage = 'Session expired. Please log in again and try setting up your passkey from the dashboard.';
      } else if (err.name === 'NotAllowedError') {
        errorMessage = 'Passkey setup was cancelled. You can set this up later from your dashboard.';
      } else if (err.name === 'NotSupportedError') {
        errorMessage = 'Your device or browser doesn\'t support passkeys. You can still use password login.';
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    router.push('/dashboard');
  };

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-sm text-gray-500 font-light">Loading...</p>
        </div>
      </div>
    );
  }

  if (step === 'welcome') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-[550px]">
          <div className="bg-white border border-gray-200 rounded-xl p-12 shadow-sm text-center">
            <div className="w-20 h-20 bg-gray-900 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <h1 className="text-3xl font-semibold text-gray-900 mb-3 tracking-tight">Welcome to Pontus!</h1>
            <p className="text-sm text-gray-500 mb-10 font-light">
              Your account has been created successfully. Let's set up secure authentication.
            </p>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 mb-8 text-left">
              <h3 className="font-semibold text-gray-900 mb-6 text-center">Secure Your Account</h3>
              
              <div className="space-y-5">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                      </svg>
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="font-semibold text-gray-900 mb-1 text-sm">Biometric Authentication</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Use your fingerprint, Face ID, or Touch ID to sign in securely without typing passwords
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="font-semibold text-gray-900 mb-1 text-sm">Faster Login</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Sign in instantly with just a touch - no need to remember or type passwords
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                    </div>
                  </div>
                  <div className="ml-4">
                    <h4 className="font-semibold text-gray-900 mb-1 text-sm">More Secure</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Passkeys are phishing-resistant and can't be stolen like passwords
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={() => setStep('setup-passkey')}
              className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium text-sm hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow active:scale-[0.99] mb-3"
            >
              Continue to Setup
            </button>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mt-6">
              <div className="flex items-start">
                <svg className="w-5 h-5 text-amber-600 mr-2 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <div>
                  <p className="text-xs font-semibold text-amber-900 mb-1">Two-Factor Authentication Required</p>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    For your security, setting up 2FA is mandatory. This protects your account from unauthorized access.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'setup-passkey') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-[550px]">
          <div className="bg-white border border-gray-200 rounded-xl p-12 shadow-sm text-center">
            {!error && (
              <>
                <div className="w-20 h-20 bg-gray-900 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
                  <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
                  </svg>
                </div>

                <h2 className="text-2xl font-semibold text-gray-900 mb-3 tracking-tight">Set up your passkey</h2>
                <p className="text-sm text-gray-500 mb-8 font-light">
                  Your device will prompt you to use Face ID, Touch ID, or your device's security method
                </p>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 mb-8 text-left">
                  <h4 className="font-medium text-gray-900 mb-4 text-sm text-center">What to expect:</h4>
                  <ol className="space-y-3 text-sm text-gray-700">
                    <li className="flex items-start">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">1</span>
                      <span>Click "Continue" below</span>
                    </li>
                    <li className="flex items-start">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">2</span>
                      <span>Your browser will ask for permission</span>
                    </li>
                    <li className="flex items-start">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">3</span>
                      <span>Use your fingerprint or Face ID</span>
                    </li>
                    <li className="flex items-start">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">4</span>
                      <span>You're all set!</span>
                    </li>
                  </ol>
                </div>

                <button
                  onClick={handleSetupPasskey}
                  disabled={loading}
                  className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium text-sm hover:bg-gray-800 transition-all duration-200 disabled:opacity-50 shadow-sm hover:shadow active:scale-[0.99] mb-3"
                >
                  {loading ? (
                    <span className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-3 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Setting up...
                    </span>
                  ) : (
                    'Continue'
                  )}
                </button>

                <button
                  onClick={() => setStep('welcome')}
                  disabled={loading}
                  className="w-full py-3 rounded-lg font-medium text-sm text-gray-600 hover:text-gray-900 transition-colors duration-200"
                >
                  Back
                </button>
              </>
            )}

            {error && (
              <>
                <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-6 border-2 border-amber-200">
                  <svg className="w-8 h-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>

                <h2 className="text-2xl font-semibold text-gray-900 mb-3 tracking-tight">Setup not available</h2>
                <p className="text-sm text-gray-600 mb-8 font-light">{error}</p>

                <button
                  onClick={handleSkip}
                  className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium text-sm hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow active:scale-[0.99]"
                >
                  Continue to Dashboard
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (step === 'complete') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-[550px]">
          <div className="bg-white border border-gray-200 rounded-xl p-12 shadow-sm text-center">
            <div className="w-20 h-20 bg-gray-900 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <h2 className="text-3xl font-semibold text-gray-900 mb-3 tracking-tight">All set!</h2>
            <p className="text-sm text-gray-500 mb-10 font-light">
              Your passkey has been registered. You can now use biometric authentication to sign in instantly.
            </p>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 mb-8">
              <p className="text-sm text-gray-700 leading-relaxed">
                Next time you sign in, just enter your email and use your fingerprint or Face ID. No password needed!
              </p>
            </div>

            <button
              onClick={handleSkip}
              className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium text-sm hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow active:scale-[0.99]"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

