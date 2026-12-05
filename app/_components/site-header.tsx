import Link from "next/link"
import { IconBrandGithub } from "@tabler/icons-react"

import { buttonVariants } from "@/components/ui/button"

const REPO_URL = "https://github.com/danpoj/stacks"

export function SiteHeader() {
  return (
    <header className="flex h-16 items-center justify-between px-6">
      <Link
        href="/"
        className="font-mono text-sm font-semibold tracking-wide uppercase"
      >
        Stacks
      </Link>
      <nav className="flex items-center gap-1">
        <Link
          href="/favicon-gen"
          className={buttonVariants({
            variant: "ghost",
            className: "font-mono tracking-wide uppercase",
          })}
        >
          Favicon
        </Link>
        {/* favicon 생성기는 기술 분석과 별개의 도구라 저장소·API 링크와 선으로 나눈다 */}
        <span
          aria-hidden
          className="px-1 font-mono text-sm text-muted-foreground select-none"
        >
          /
        </span>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub repository"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <IconBrandGithub className="size-5" />
        </a>
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({
            variant: "ghost",
            className: "font-mono tracking-wide uppercase",
          })}
        >
          API
        </a>
      </nav>
    </header>
  )
}
