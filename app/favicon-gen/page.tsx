import type { Metadata } from "next"

import { Separator } from "@/components/ui/separator"

import { FaviconGenerator } from "./_components/favicon-generator"

const TITLE = "Favicon generator"
const DESCRIPTION =
  "Upload any image or draw one pixel by pixel, and get favicon.ico, Apple touch and maskable PWA icons, plus a web manifest — packaged as a zip for plain HTML or the Next.js App Router. Runs entirely in your browser."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/favicon-gen" },
  openGraph: { url: "/favicon-gen", title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
}

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pt-8 pb-16">
      <section className="grid items-start gap-6 md:grid-cols-[auto_1fr] md:gap-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{TITLE}</h1>
          <p className="font-mono text-sm tracking-wide uppercase">
            Any image → every icon
          </p>
        </div>
        <div className="flex flex-col gap-6">
          <p className="text-lg leading-snug text-balance text-muted-foreground md:text-xl">
            {DESCRIPTION}
          </p>
          <Separator />
          <p className="text-sm text-muted-foreground">
            Your image never leaves this device: resizing, ICO encoding and
            zipping all happen in the browser.
          </p>
        </div>
      </section>

      <FaviconGenerator />
    </main>
  )
}
