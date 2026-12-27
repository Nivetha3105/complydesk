import './globals.css';
import type { Metadata } from 'next';
import { Inter, Fraunces, JetBrains_Mono } from 'next/font/google';
import { AuthProvider } from '@/lib/AuthContext';
import { ThemeProvider } from '@/lib/ThemeContext';
import { Toaster } from '@/components/ui/toaster';
import { OfflineBanner, InstallPrompt, UpdateToast } from '@/components/shell/PwaBits';
import { ServiceWorkerRegistrar } from '@/components/shell/ServiceWorkerRegistrar';
import { APP_NAME, APP_TAGLINE } from '@/lib/constants';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — ${APP_TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    'AICTE approval workflow, compliance monitoring and alert management with AI document validation. Demo prototype with fictional data.',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#F4A300" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className={`${inter.variable} ${fraunces.variable} ${jetbrains.variable} font-body`}>
        <ThemeProvider>
          <AuthProvider>
            <OfflineBanner />
            {children}
            <InstallPrompt />
            <UpdateToast />
            <Toaster />
            <ServiceWorkerRegistrar />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
