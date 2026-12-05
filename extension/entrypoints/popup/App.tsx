import { useEffect, useState } from "react"
import { browser } from "wxt/browser"

import {
  analyzeTab,
  API_URL,
  iconUrl,
  UnsupportedPageError,
  type Technology,
} from "@/lib/analyze"
import { BANNER } from "@/lib/banner"
import { readCache, writeCache } from "@/lib/cache"
import { readTheme, saveTheme, type Theme } from "@/lib/theme"

type State =
  | { status: "loading"; step: "reading" | "matching" }
  | { status: "unsupported" }
  | { status: "error"; message: string }
  | {
      status: "done"
      url: string
      technologies: Technology[]
      analyzedAt: number
    }

type TabKey = "stack" | "dns"

const STEP_LABEL = {
  reading: "Reading page…",
  matching: "Matching fingerprints…",
}

export function App() {
  const [state, setState] = useState<State>({
    status: "loading",
    step: "reading",
  })
  const [tab, setTab] = useState<{ id: number; url: string }>()
  const [run, setRun] = useState(0)
  const [view, setView] = useState<TabKey>("stack")

  useEffect(() => {
    let cancelled = false
    const set = (s: State) => !cancelled && setState(s)
    set({ status: "loading", step: "reading" })

    void (async () => {
      const [active] = await browser.tabs.query({
        active: true,
        currentWindow: true,
      })
      // chrome://, 웹 스토어 같은 페이지에는 스크립트를 넣을 수 없다
      if (!active?.id || !active.url || !/^https?:/.test(active.url))
        return set({ status: "unsupported" })
      if (!cancelled) setTab({ id: active.id, url: active.url })

      // 팝업을 다시 열었을 때는 저장해 둔 결과를 그대로 쓴다. 새로고침 버튼(run > 0)을 누르면 다시 분석한다
      if (run === 0) {
        const cached = await readCache(active.id, active.url).catch(
          () => undefined
        )
        if (cached) return set({ status: "done", ...cached })
      }

      try {
        const result = await analyzeTab(active.id, (step) =>
          set({ status: "loading", step })
        )
        const done = {
          url: result.url,
          technologies: result.technologies,
          analyzedAt: Date.now(),
        }
        set({ status: "done", ...done })
        // 팝업이 닫히면 이 코드도 멈추므로, 분석이 끝나기 전에 닫으면 다음에 열 때 다시 분석한다
        await writeCache(active.id, { ...done, url: active.url }).catch(
          () => {}
        )
      } catch (e) {
        set(
          e instanceof UnsupportedPageError
            ? { status: "unsupported" }
            : { status: "error", message: String((e as Error).message ?? e) }
        )
      }
    })()

    return () => {
      cancelled = true
    }
  }, [run])

  return (
    <div className="flex max-h-[600px] flex-col">
      <Header
        loading={state.status === "loading"}
        onRefresh={() => setRun((n) => n + 1)}
      />
      <Tabs
        view={view}
        onChange={setView}
        counts={
          state.status === "done"
            ? {
                stack: state.technologies.filter((t) => !t.dnsOnly).length,
                dns: state.technologies.filter((t) => t.dnsOnly).length,
              }
            : undefined
        }
        host={tab ? new URL(tab.url).hostname : undefined}
      />
      <main className="min-h-0 flex-1 overflow-y-auto">
        {state.status === "loading" && <Loading step={state.step} />}
        {state.status === "unsupported" && (
          <Message title="Can't analyze this page">
            Open a regular website (http or https) and click the Stacks icon
            again. Browser pages and the Chrome Web Store are off limits to
            extensions.
          </Message>
        )}
        {state.status === "error" && (
          <Message title="Analysis failed" destructive>
            <span className="font-mono text-xs break-all">{state.message}</span>
          </Message>
        )}
        {state.status === "done" && (
          <Results view={view} technologies={state.technologies} />
        )}
      </main>
      {state.status === "done" && (
        <footer className="flex justify-end border-t px-4 py-2.5">
          <a
            href={`${API_URL}/`}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Visit our site →
          </a>
        </footer>
      )}
    </div>
  )
}

function Header({
  loading,
  onRefresh,
}: {
  loading: boolean
  onRefresh: () => void
}) {
  // 헤더는 테마와 상관없이 늘 어두운 바탕에 흰 글자다 (neutral-950 = 라이트 모드의 foreground).
  // 다크 모드에선 본문 바탕과 같은 색이라 아래에 구분선을 둔다
  return (
    <header className="flex items-center gap-3 bg-neutral-950 px-5 py-5 text-white dark:border-b">
      <h1 className="min-w-0 flex-1">
        <Banner />
        <span className="sr-only">Stacks</span>
      </h1>
      <IconButton onClick={onRefresh} disabled={loading} label="Analyze again">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-4 ${loading ? "animate-spin" : ""}`}
          aria-hidden
        >
          <path d="M20 11A8.1 8.1 0 0 0 4.5 9M4 5v4h4" />
          <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
        </svg>
      </IconButton>
      <ThemeToggle />
    </header>
  )
}

// 홈 배너처럼 █ 는 본체 색, 그림자 선 문자는 흐린 색으로 칠한다
function Banner() {
  return (
    <pre
      aria-hidden
      className="w-fit font-mono text-[7px] leading-[1.1] select-none"
    >
      {BANNER.map((line, i) => (
        <div key={i}>
          {line.split(/(█+)/).map((run, j) =>
            run.startsWith("█") ? (
              <span key={j}>{run}</span>
            ) : (
              <span key={j} className="text-white/50">
                {run}
              </span>
            )
          )}
        </div>
      ))}
    </pre>
  )
}

function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const next = theme === "dark" ? "light" : "dark"
  return (
    <IconButton
      onClick={() => {
        saveTheme(next)
        setTheme(next)
      }}
      label={next === "dark" ? "Switch to dark mode" : "Switch to light mode"}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
        aria-hidden
      >
        {theme === "dark" ? (
          // 해: 누르면 라이트 모드
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </>
        ) : (
          // 달: 누르면 다크 모드
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        )}
      </svg>
    </IconButton>
  )
}

function IconButton({
  label,
  ...props
}: { label: string } & Omit<React.ComponentProps<"button">, "type">) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className="inline-flex size-7 shrink-0 items-center justify-center text-white/60 transition-colors outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-40"
      {...props}
    />
  )
}

const TAB_LABEL: Record<TabKey, string> = { stack: "Stack", dns: "DNS" }

function Tabs({
  view,
  onChange,
  counts,
  host,
}: {
  view: TabKey
  onChange: (view: TabKey) => void
  counts?: Record<TabKey, number>
  host?: string
}) {
  return (
    <nav className="flex items-stretch border-b">
      <div role="tablist" className="flex">
        {(["stack", "dns"] as const).map((key) => {
          const active = key === view
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(key)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-5 py-2.5 font-mono text-xs tracking-wide uppercase transition-colors outline-none focus-visible:bg-muted ${
                active
                  ? "border-foreground bg-muted text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {TAB_LABEL[key]}
              {counts && (
                <span className="text-[10px] text-muted-foreground">
                  {counts[key]}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p
        title={host}
        className="ml-auto min-w-0 self-center truncate px-4 text-xs text-muted-foreground"
      >
        {host}
      </p>
    </nav>
  )
}

function Loading({ step }: { step: keyof typeof STEP_LABEL }) {
  return (
    <div aria-busy className="flex flex-col gap-4 px-4 py-4">
      <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
        {STEP_LABEL[step]}
      </p>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="size-8 shrink-0 animate-pulse bg-muted" />
          <div
            className="h-3.5 animate-pulse bg-muted"
            style={{ width: `${40 + ((i * 23) % 40)}%` }}
          />
        </div>
      ))}
    </div>
  )
}

function Message({
  title,
  destructive,
  children,
}: {
  title: string
  destructive?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5 px-4 py-6">
      <p className={`font-semibold ${destructive ? "text-destructive" : ""}`}>
        {title}
      </p>
      <p className="text-muted-foreground">{children}</p>
    </div>
  )
}

// Wappalyzer 처럼 카테고리별로 묶는다. 여러 카테고리에 속한 기술은 각각에 나온다.
// 서버가 카테고리 우선순위 순으로 정렬해 주므로 처음 나온 순서를 그대로 쓴다
function groupByCategory(techs: Technology[]) {
  const groups = new Map<string, Technology[]>()
  for (const t of techs)
    for (const c of t.categories.length ? t.categories : ["Other"]) {
      const list = groups.get(c)
      if (list) list.push(t)
      else groups.set(c, [t])
    }
  return [...groups]
}

function Results({
  view,
  technologies,
}: {
  view: TabKey
  technologies: Technology[]
}) {
  const techs = technologies.filter((t) =>
    view === "dns" ? t.dnsOnly : !t.dnsOnly
  )

  if (techs.length === 0)
    return view === "dns" ? (
      <Message title="No services found in DNS">
        The domain's MX and TXT records didn't match a known service.
      </Message>
    ) : (
      <Message title="No technologies detected">
        Nothing on this page matched a known fingerprint.
      </Message>
    )

  return (
    <div className="px-4 py-4">
      {view === "dns" && (
        <p className="mb-4 text-xs text-muted-foreground">
          Services the organization uses, found in MX and TXT records
        </p>
      )}
      {/* Wappalyzer 처럼 카테고리 묶음을 두 줄(column)로 흘려 놓는다. 묶음은 열 사이에서 쪼개지지 않는다 */}
      <div className="columns-2 gap-x-6">
        {groupByCategory(techs).map(([category, list]) => (
          <Group key={category} label={category} techs={list} />
        ))}
      </div>
    </div>
  )
}

function Group({ label, techs }: { label: string; techs: Technology[] }) {
  return (
    <section className="mb-5 break-inside-avoid">
      <h2 className="mb-2 font-mono text-xs font-bold text-foreground capitalize">
        {label}
      </h2>
      <ul className="flex flex-col gap-2">
        {techs.map((t) => (
          <li key={t.name}>
            <TechRow tech={t} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function TechRow({ tech: t }: { tech: Technology }) {
  const content = (
    <>
      {/* 바탕과 비슷한 색의 로고도 보이도록 타일 위에 올린다.
          라이트 모드는 옅은 반투명 회색, 다크 모드는 검은 로고(GitHub 등)도 보일 만큼만 밝은 반투명 회색 */}
      <span className="flex size-8 shrink-0 items-center justify-center bg-neutral-900/[0.03] p-1.5 dark:bg-white/10">
        <img
          src={iconUrl(t.icon)}
          alt=""
          width={20}
          height={20}
          loading="lazy"
          className="size-5 object-contain"
        />
      </span>
      <span className="min-w-0 truncate font-medium">{t.name}</span>
      {t.version && (
        <span className="shrink-0 font-mono text-xs text-muted-foreground">
          {t.version}
        </span>
      )}
      {t.confidence < 100 && (
        <span className="ml-auto shrink-0 border px-1 font-mono text-[10px] text-muted-foreground">
          {t.confidence}%
        </span>
      )}
    </>
  )
  // 버전은 이름 바로 오른쪽에, 확신도 배지는 줄 끝에 둔다
  const className = "flex items-center gap-3"
  return t.website ? (
    <a
      href={t.website}
      target="_blank"
      rel="noreferrer"
      title={t.evidence}
      className={`${className} -mx-1.5 px-1.5 py-0.5 hover:bg-muted`}
    >
      {content}
    </a>
  ) : (
    <div title={t.evidence} className={className}>
      {content}
    </div>
  )
}
