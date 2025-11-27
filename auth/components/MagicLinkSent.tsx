/**
 * Magic Link Sent Component
 * 
 * Confirmation screen after magic link is sent
 */

'use client';

interface MagicLinkSentProps {
  email: string;
  onBack: () => void;
}

export default function MagicLinkSent({ email, onBack }: MagicLinkSentProps) {
  return (
    <div className="text-center">
      <div className="w-16 h-16 bg-gray-900 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
        <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </div>

      <h2 className="text-2xl font-semibold text-gray-900 mb-3 tracking-tight">Check your email</h2>
      <p className="text-sm text-gray-500 mb-2 font-light">
        We sent a verification link to <span className="font-medium text-gray-900">{email}</span>
      </p>
      <div className="inline-flex items-center px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg mb-6">
        <svg className="w-4 h-4 mr-1.5" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
        </svg>
        <span className="text-xs font-medium">Two-factor authentication</span>
      </div>

      <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 mb-8 text-left">
        <ol className="space-y-4">
          <li className="flex items-start">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">1</span>
            <div className="flex-1">
              <p className="text-sm text-gray-700">Check your inbox (and spam folder)</p>
            </div>
          </li>
          <li className="flex items-start">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">2</span>
            <div className="flex-1">
              <p className="text-sm text-gray-700">Click the link in the email</p>
            </div>
          </li>
          <li className="flex items-start">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-900 text-white text-xs font-semibold mr-3 flex-shrink-0 mt-0.5">3</span>
            <div className="flex-1">
              <p className="text-sm text-gray-700">You'll be signed in automatically</p>
            </div>
          </li>
        </ol>
      </div>

      <div className="flex items-center justify-center space-x-6 text-xs text-gray-400 mb-8 font-light">
        <div className="flex items-center">
          <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>Expires in 10 minutes</span>
        </div>
        <div className="flex items-center">
          <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>Single use only</span>
        </div>
      </div>

      <button
        onClick={onBack}
        className="text-sm text-gray-500 hover:text-gray-900 font-medium transition-colors duration-200 flex items-center justify-center mx-auto group"
      >
        <svg className="w-4 h-4 mr-1 group-hover:-translate-x-1 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to login
      </button>
    </div>
  );
}

