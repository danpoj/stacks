import Link from "next/link"

import { Separator } from "@/components/ui/separator"
import { fingerprintStats } from "@/lib/detect"
import {
  WEBAPPANALYZER_COMMIT,
  WEBAPPANALYZER_REPO,
} from "@/lib/webappanalyzer"

import { ThemeToggle } from "./theme-toggle"

const REPO_URL = "https://github.com/danpoj/stacks"

const number = new Intl.NumberFormat("en-US")

type FooterLink = { label: string; href: string; external?: boolean }

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Project",
    links: [
      { label: "Source code", href: REPO_URL, external: true },
      { label: "Report an issue", href: `${REPO_URL}/issues`, external: true },
      {
        label: "License (GPL-3.0)",
        href: `${REPO_URL}/blob/main/LICENSE`,
        external: true,
      },
      { label: "Privacy policy", href: "/privacy" },
    ],
  },
  {
    title: "Tools",
    links: [{ label: "Favicon generator", href: "/favicon-gen" }],
  },
  {
    title: "API",
    links: [
      { label: "Reference", href: "/api/docs", external: true },
      { label: "OpenAPI spec", href: "/api/openapi.json", external: true },
    ],
  },
]

function FooterLinkItem({ label, href, external }: FooterLink) {
  const className =
    "text-muted-foreground transition-colors hover:text-foreground"

  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {label} <span aria-hidden>↗</span>
      </a>
    )
  }
  // /api/* 는 Hono 라우트라 Link 로 클라이언트 이동하면 안 된다
  if (href.startsWith("/api/")) {
    return (
      <a href={href} className={className}>
        {label}
      </a>
    )
  }
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <div className="flex flex-col gap-10 px-6 py-12 md:flex-row md:justify-between">
        <div className="flex max-w-sm flex-col gap-4">
          <Link
            href="/"
            className="font-mono text-sm font-semibold tracking-wide uppercase"
          >
            Stacks
          </Link>
          <p className="text-sm text-muted-foreground">
            Detection rules and logos come from{" "}
            <a
              href={WEBAPPANALYZER_REPO}
              target="_blank"
              rel="noreferrer"
              className="text-foreground underline-offset-4 hover:underline"
            >
              enthec/webappanalyzer
            </a>
            , the community-maintained continuation of Wappalyzer&apos;s
            open-source fingerprints.
          </p>
          <dl className="flex gap-6 font-mono text-xs tracking-wide uppercase">
            <div>
              <dt className="text-muted-foreground">Fingerprints</dt>
              <dd className="mt-1 text-foreground">
                {number.format(fingerprintStats.technologies)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Categories</dt>
              <dd className="mt-1 text-foreground">
                {number.format(fingerprintStats.categories)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Data version</dt>
              <dd className="mt-1">
                <a
                  href={`${WEBAPPANALYZER_REPO}/tree/${WEBAPPANALYZER_COMMIT}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  {WEBAPPANALYZER_COMMIT.slice(0, 7)}
                </a>
              </dd>
            </div>
          </dl>
        </div>

        <nav className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3 md:gap-16">
          {COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-3">
              <h3 className="font-mono text-xs tracking-wide text-foreground uppercase">
                {col.title}
              </h3>
              <ul className="flex flex-col gap-2">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <FooterLinkItem {...link} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <Separator />

      <div className="flex flex-col gap-3 px-6 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between">
        <p className="max-w-2xl">
          Not affiliated with Wappalyzer or Enthec. Technology names and logos
          are trademarks of their respective owners. Results are heuristic and
          may be incomplete.
        </p>
        <div className="flex shrink-0 items-center gap-4">
          <p>
            Stacks is free software under the{" "}
            <a
              href={`${REPO_URL}/blob/main/LICENSE`}
              target="_blank"
              rel="noreferrer"
              className="text-foreground underline-offset-4 hover:underline"
            >
              GNU GPL v3
            </a>
            .
          </p>
          <ThemeToggle />
        </div>
      </div>
    </footer>
  )
}
