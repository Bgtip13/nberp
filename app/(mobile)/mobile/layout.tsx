import type { Viewport } from 'next'
import { MobileNav } from '@/components/mobile/mobile-nav'
import { OfflineIndicator } from '@/components/mobile/offline-indicator'
import { InstallPrompt } from '@/components/mobile/install-prompt'
import { MobileAuthGuard } from '@/components/mobile/auth-guard'
import '@/app/globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: '#0ea5e9',
}

export const metadata = {
  title: 'Aplikasi Pengemudi NB Projects',
  description: 'Aplikasi mobile untuk pengemudi NB Projects',
  authors: [{ name: 'NB Projects' }],
  creator: 'NB Projects',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Pengemudi NB Projects'
  }
}

export default function MobileLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <MobileAuthGuard>
      <div className="min-h-screen bg-gray-50">
        {/* Offline/Online Status */}
        <OfflineIndicator />

        {/* Main Content with bottom padding for nav */}
        <main className="pb-16 pt-safe">
          {children}
        </main>

        {/* Bottom Navigation */}
        <MobileNav />

        {/* Install Prompt */}
        <InstallPrompt />
      </div>
    </MobileAuthGuard>
  )
}
