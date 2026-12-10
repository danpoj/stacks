import Image from "next/image"
import Link from "next/link"
import { IconBrandGithub } from "@tabler/icons-react"

import { buttonVariants } from "@/components/ui/button"

const REPO_URL = "https://github.com/danpoj/stacks"
const AUTHOR_URL = "https://danpoj.site/"

export function SiteHeader() {
  return (
    <header className="flex h-16 items-center justify-between px-6">
      <div className="flex items-center gap-2">
        <a href={AUTHOR_URL} aria-label="danpoj.site" className="shrink-0">
          {/* 테마에 맞는 로고 하나만 보이도록 두 장을 겹쳐 둔다 */}
          <Image
            src="/logo-black.svg"
            alt=""
            width={24}
            height={24}
            unoptimized
            className="size-6 dark:hidden"
          />
          <Image
            src="/logo-white.svg"
            alt=""
            width={24}
            height={24}
            unoptimized
            className="hidden size-6 dark:block"
          />
        </a>
        <span
          aria-hidden
          className="font-mono text-sm text-muted-foreground select-none"
        >
          /
        </span>
        <Link
          href="/"
          className="font-mono text-sm font-semibold tracking-wide uppercase"
        >
          Stacks
        </Link>
      </div>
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
