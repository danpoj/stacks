import type { Metadata } from "next"

import { Separator } from "@/components/ui/separator"

const TITLE = "Privacy policy"
const DESCRIPTION =
  "What the Stacks website and Chrome extension send to our server, what we do with it, and what we never collect."
const UPDATED = "December 5, 2026"
const REPO_URL = "https://github.com/danpoj/stacks"

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: { url: "/privacy", title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-mono text-sm tracking-wide uppercase">{title}</h2>
      <div className="flex flex-col gap-3 leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
        {children}
      </div>
    </section>
  )
}

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pt-8 pb-16">
      <section className="grid items-start gap-6 md:grid-cols-[auto_1fr] md:gap-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{TITLE}</h1>
          <p className="font-mono text-sm tracking-wide uppercase">
            Updated {UPDATED}
          </p>
        </div>
        <div className="flex flex-col gap-6">
          <p className="text-xl leading-snug text-balance text-muted-foreground md:text-2xl">
            Stacks has no accounts, no ads and no analytics. Page data is sent
            to our server only to detect technologies, and is not stored.
          </p>
          <Separator />
        </div>
      </section>

      <div className="flex max-w-3xl flex-col gap-12">
        <Section title="Chrome extension">
          <p>
            The extension does nothing until you click its toolbar icon. It
            then reads the tab you are on, once, and sends the following to{" "}
            <strong>stacks.danpoj.site</strong> over HTTPS:
          </p>
          <ul>
            <li>
              <strong>The page address</strong> (URL).
            </li>
            <li>
              <strong>The page&apos;s HTML</strong> as currently rendered, up
              to 2 MB.
            </li>
            <li>
              <strong>The page&apos;s response headers</strong>, read by
              requesting the same address again.
            </li>
            <li>
              <strong>Cookie names.</strong> Cookie values are left out, except
              for a short public list of cookies whose value identifies a
              technology, such as a language code or a version number. The
              list comes from the fingerprints and can be read at{" "}
              {/* /api/* 는 Hono 라우트라 Link 로 클라이언트 이동하면 안 된다 */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/api/stack/globals"
                className="text-foreground underline underline-offset-4"
              >
                /api/stack/globals
              </a>
              . HttpOnly cookies, which usually hold login sessions, are never
              readable by the extension.
            </li>
            <li>
              <strong>Script URLs and request hostnames</strong> the page has
              loaded.
            </li>
            <li>
              <strong>Values of specific JavaScript globals</strong> that
              fingerprints check, such as a library&apos;s version number.
            </li>
          </ul>
          <p>
            If the page you analyze shows personal information, such as an
            inbox or an account page, its HTML contains that information. Only
            use the extension on pages you are comfortable sending.
          </p>
          <p>
            The extension keeps each tab&apos;s result in session storage so
            reopening the popup doesn&apos;t analyze the page again. The browser
            clears it when it closes. Your theme choice is kept in local
            storage. Neither leaves your browser.
          </p>
        </Section>

        <Section title="Website">
          <p>
            When you enter an address, our server fetches that site itself and
            analyzes its HTML, headers, cookies, scripts and DNS records. Your
            own cookies or browsing data are not involved. The website keeps
            your view preference and any favicon you draw in your
            browser&apos;s local storage; the favicon generator runs entirely
            in your browser.
          </p>
        </Section>

        <Section title="What we do with it">
          <ul>
            <li>
              Data is used only to detect technologies and return the result
              to you.
            </li>
            <li>
              It is processed in memory and is <strong>not stored</strong> in
              any database or file.
            </li>
            <li>
              It is <strong>not sold, shared or used for advertising</strong>,
              profiling or training.
            </li>
            <li>
              To finish an analysis, the server downloads the script and
              stylesheet files the page loads, and looks up the site&apos;s DNS
              records.
            </li>
          </ul>
        </Section>

        <Section title="Hosting">
          <p>
            Stacks runs on Vercel. Like any web host, Vercel records standard
            request logs (such as IP address, request path and time) for
            operation and security. Request bodies, which carry the page data
            sent by the extension, are not logged.
          </p>
        </Section>

        <Section title="Open source">
          <p>
            Stacks is free software under the GNU GPL v3. You can read exactly
            what the extension collects and what the server does with it in
            the{" "}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-foreground underline underline-offset-4"
            >
              source code
            </a>
            .
          </p>
        </Section>

        <Section title="Changes and contact">
          <p>
            If this policy changes, this page and its date will be updated.
            For questions or requests,{" "}
            <a
              href={`${REPO_URL}/issues`}
              target="_blank"
              rel="noreferrer"
              className="text-foreground underline underline-offset-4"
            >
              open an issue on GitHub
            </a>
            .
          </p>
        </Section>
      </div>
    </main>
  )
}
