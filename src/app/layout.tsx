import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import 'react-grid-layout/css/styles.css'
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration'

// Fonts are self-hosted (woff2 in ./fonts, sourced from @fontsource) rather than
// fetched from Google at build time. next/font/google was intermittently failing
// the production build with "An error occurred in next/font" when Google's font
// API returned an unexpected response. Self-hosting removes that build-time
// network dependency entirely. Variable names + weight ranges are unchanged so
// globals.css and every consumer keep working as before.
const inter = localFont({
  src: './fonts/inter-latin-wght-normal.woff2',
  variable: '--font-inter',
  weight: '100 900',
  display: 'swap',
})
const leagueSpartan = localFont({
  src: './fonts/league-spartan-latin-wght-normal.woff2',
  variable: '--font-league-spartan',
  weight: '100 900',
  display: 'swap',
})
const manrope = localFont({
  src: './fonts/manrope-latin-wght-normal.woff2',
  variable: '--font-manrope',
  weight: '200 800',
  display: 'swap',
})
const oswald = localFont({
  src: './fonts/oswald-latin-wght-normal.woff2',
  variable: '--font-oswald',
  weight: '200 700',
  display: 'swap',
})
const robotoSlab = localFont({
  src: './fonts/roboto-slab-latin-wght-normal.woff2',
  variable: '--font-roboto-slab',
  weight: '100 900',
  display: 'swap',
})
const rajdhani = localFont({
  src: [
    { path: './fonts/rajdhani-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/rajdhani-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/rajdhani-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-rajdhani',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'NWHub',
  description: 'Northern Warrior Business Hub',
  // Explicit admin manifest (was app/manifest.ts, a file-convention manifest
  // that Next auto-injected site-wide and overrode the coach manifest on
  // /coach). As a plain metadata field the coach layout's nested manifest now
  // cleanly replaces it on /coach pages.
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png',     sizes: '180x180' },
      { url: '/icons/apple-touch-icon-167.png', sizes: '167x167' },
      { url: '/icons/apple-touch-icon-152.png', sizes: '152x152' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NWHub',
  },
}

// viewportFit: 'cover' lets env(safe-area-inset-*) work under the translucent
// status bar / home indicator on iOS (the app runs as an installed PWA).
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090c12',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=JSON.parse(localStorage.getItem('nwhub-theme')||'{}');if(t.state&&t.state.theme==='light')document.documentElement.classList.add('nw-light')}catch(e){try{if(localStorage.getItem('nw-theme')==='light')document.documentElement.classList.add('nw-light')}catch(e2){}}` }} />
      </head>
      <body suppressHydrationWarning className={`${inter.variable} ${leagueSpartan.variable} ${manrope.variable} ${oswald.variable} ${robotoSlab.variable} ${rajdhani.variable} font-ui antialiased bg-[#090c12]`}>
        <ServiceWorkerRegistration />
        {children}
      </body>
    </html>
  )
}
