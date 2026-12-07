import { IconArrowUpRight } from "@tabler/icons-react"

export const CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/colhmoghmgmoidbighfmppjonbhocbna"

// 크롬 로고: 빨강·노랑·초록 세 조각은 안쪽 원에 접하는 직선으로 나뉜다 (R=24, r=11 로 계산한 좌표)
function ChromeLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path
        fill="#EA4335"
        d="M24 13L45.33 13A24 24 0 0 0 3.81 11.03L14.47 29.5A11 11 0 0 1 24 13Z"
      />
      <path
        fill="#FBBC04"
        d="M33.53 29.5L22.86 47.97A24 24 0 0 0 45.33 13L24 13A11 11 0 0 1 33.53 29.5Z"
      />
      <path
        fill="#34A853"
        d="M14.47 29.5L3.81 11.03A24 24 0 0 0 22.86 47.97L33.53 29.5A11 11 0 0 1 14.47 29.5Z"
      />
      <circle cx="24" cy="24" r="11" fill="#fff" />
      <circle cx="24" cy="24" r="9" fill="#1A73E8" />
    </svg>
  )
}

// 히어로 왼쪽 배너 아래 빈 공간에 두는 크롬 확장 홍보 카드
export function ExtensionPromo() {
  return (
    <a
      href={CHROME_STORE_URL}
      target="_blank"
      rel="noreferrer"
      className="group relative flex max-w-md items-center gap-4 overflow-hidden border p-4 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {/* 왼쪽 강조선: 호버 시 위에서 아래로 채워진다 */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-0.5 origin-top scale-y-0 bg-foreground transition-transform duration-300 group-hover:scale-y-100 motion-reduce:transition-none"
      />
      <span className="flex size-11 shrink-0 items-center justify-center border bg-background">
        <ChromeLogo className="size-7" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 font-mono text-xs tracking-wide text-muted-foreground uppercase">
          <span className="bg-foreground px-1.5 py-0.5 text-[10px] leading-none text-background">
            New
          </span>
          Chrome extension
        </span>
        <span className="text-sm leading-snug text-balance">
          Profile the site you&apos;re on with one click from the toolbar.
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 font-mono text-xs tracking-wide uppercase">
        <span className="hidden sm:inline">Add to Chrome</span>
        <IconArrowUpRight className="size-4" />
      </span>
    </a>
  )
}
