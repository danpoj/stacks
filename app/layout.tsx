import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { SiteFooter } from "@/app/_components/site-footer"
import { SiteHeader } from "@/app/_components/site-header"
import { ThemeProvider } from "@/app/_components/theme-provider"
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

const SITE_NAME = "Stacks"
const TAGLINE = "The web technology profiler"
const DESCRIPTION =
  "Enter a URL to uncover the frameworks, hosting, analytics and CDNs behind any site. Matched against thousands of webappanalyzer fingerprints across HTML, headers, cookies and DNS."
const REPO_URL = "https://github.com/danpoj/stacks"

// OG 이미지 같은 절대 URL 의 기준. Vercel 에서는 프로덕션 도메인을, 로컬에서는 dev 서버를 쓴다
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : `http://localhost:${process.env.PORT ?? 3000}`

// og:image 는 app/opengraph-image.tsx 가 자동으로 채운다
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${TAGLINE}`,
    template: `%s — ${SITE_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Wappalyzer",
    "webappanalyzer",
    "technology profiler",
    "tech stack detection",
    "website technology lookup",
    "framework detection",
    "CDN detection",
    "analytics detection",
    "fingerprinting",
    "REST API",
  ],
  authors: [{ name: "danpoj", url: "https://github.com/danpoj" }],
  creator: "danpoj",
  category: "technology",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: DESCRIPTION,
  },
  robots: { index: true, follow: true },
  other: { "source-code": REPO_URL },
}

// globals.css 의 배경색과 맞춘다
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      // next-themes 가 하이드레이션 전에 class 와 color-scheme 을 바꾸므로 불일치 경고를 끈다
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable)}
    >
      <body className="flex min-h-svh flex-col">
        <ThemeProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  )
}
