import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/shared/providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Smokey Chilly · Vesu, Surat', template: '%s · Smokey Chilly' },
  description: 'Smokey Chilly in Vesu, Surat. North Indian, Chinese, Italian and Mexican, ordered from your table by QR code.',
  applicationName: 'Smokey Chilly',
  appleWebApp: { capable: true, title: 'Smokey Chilly' },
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
