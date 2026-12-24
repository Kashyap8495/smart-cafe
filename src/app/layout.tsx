import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/shared/providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'The Daily Brew Café', template: '%s · The Daily Brew' },
  description: 'QR ordering and café management',
  applicationName: 'Smart Cafe',
  appleWebApp: { capable: true, title: 'Smart Cafe' },
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#263A29' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
