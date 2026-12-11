import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from '@/lib/providers'
import { Toaster } from '@/components/ui/sonner'
import { BRAND } from '@/lib/constants/brand'
import { createClient } from '@/lib/supabase/server'

const inter = Inter({ subsets: ['latin'] })

export const viewport: Viewport = {
  themeColor: "#0ea5e9",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
}

/** Judul tab/PWA mengikuti nama perusahaan pelanggan (dari company_settings). */
export async function generateMetadata(): Promise<Metadata> {
  let name: string = BRAND.name
  try {
    const supabase = await createClient()
    const { data } = await supabase.rpc('get_public_branding')
    const row = Array.isArray(data) ? data[0] : data
    if (row?.company_name) name = row.company_name
  } catch {
    // database belum siap / belum diaktifkan: pakai nama bawaan
  }

  return {
    title: name,
    description: `${name} — Sistem Perencanaan Sumber Daya Perusahaan`,
    applicationName: name,
    manifest: '/manifest.json',
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
        { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: name,
    },
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <Providers>
          {children}
          <Toaster position="top-center" />
        </Providers>
      </body>
    </html>
  )
}
