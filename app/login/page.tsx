/**
 * Login Page
 * 
 * Main authentication entry point
 * Email-first flow with WebAuthn/passkey and magic link options
 */

'use client';

import { useState } from 'react';
import EmailStep from '@/auth/components/EmailStep';
import AuthMethodStep from '@/auth/components/AuthMethodStep';
import MagicLinkSent from '@/auth/components/MagicLinkSent';

export default function LoginPage() {
  const [step, setStep] = useState<'email' | 'auth-method' | 'magic-link-sent'>('email');
  const [email, setEmail] = useState('');
  const [loginData, setLoginData] = useState<any>(null);

  const handleEmailSubmit = (submittedEmail: string, data: any) => {
    setEmail(submittedEmail);
    setLoginData(data);
    setStep('auth-method');
  };

  const handleMagicLinkSent = () => {
    setStep('magic-link-sent');
  };

  const handleBack = () => {
    setStep('email');
    setLoginData(null);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-[450px]">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-gray-900 rounded-lg mb-5">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-gray-900 mb-2 tracking-tight">Pontus</h1>
          <p className="text-sm text-gray-500 font-light">Secure Cross-Border Payments</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-12 shadow-sm hover:shadow-md transition-shadow duration-300">
          {step === 'email' && (
            <EmailStep onSubmit={handleEmailSubmit} />
          )}

          {step === 'auth-method' && loginData && (
            <AuthMethodStep
              email={email}
              loginData={loginData}
              onBack={handleBack}
              onMagicLinkSent={handleMagicLinkSent}
            />
          )}

          {step === 'magic-link-sent' && (
            <MagicLinkSent email={email} onBack={handleBack} />
          )}
        </div>

        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">
            Don't have an account?{' '}
            <a href="/signup" className="text-gray-900 hover:text-gray-600 font-medium transition-colors duration-200">
              Sign up
            </a>
          </p>
        </div>

        <div className="mt-12 flex items-center justify-center space-x-6 text-xs text-gray-400">
          <a href="#" className="hover:text-gray-600 transition-colors duration-200">Terms</a>
          <span>•</span>
          <a href="#" className="hover:text-gray-600 transition-colors duration-200">Privacy</a>
          <span>•</span>
          <a href="#" className="hover:text-gray-600 transition-colors duration-200">Help</a>
        </div>
      </div>
    </div>
  );
}

