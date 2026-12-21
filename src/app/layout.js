import { Suspense } from 'react';
import './globals.css';
import NavigationLoader from '@/components/Loader/NavigationLoader.js';

export const viewport = { width: 'device-width', initialScale: 1 };

export const metadata = {
  title: 'OptimIQ Consultus',
  description: 'OptimIQ Consultus member portal',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Suspense fallback={null}><NavigationLoader /></Suspense>
      </body>
    </html>
  );
}

