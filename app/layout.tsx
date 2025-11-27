import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pontus - Secure Authentication',
  description: 'Enterprise-grade authentication for cross-border payments',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

