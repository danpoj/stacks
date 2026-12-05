import { Suspense, ViewTransition } from "react"
import {
  IconAlertTriangle,
  IconShieldX,
  IconWorldOff,
} from "@tabler/icons-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BANNER } from "@/lib/banner"
import type { Blocked } from "@/lib/blocked"
import { analyzeSite, type Detected } from "@/lib/detect"

import { AnalyzeForm } from "./_components/analyze-form"
import { AnalyzingStatus } from "./_components/analyzing-status"
import { HideWhileAnalyzing } from "./_components/hide-while-analyzing"
import { MetadataReport } from "./_components/metadata-report"
import { PopularSites } from "./_components/popular-sites"
import { ResultsView, ViewToggle } from "./_components/results-view"
import { SectionLabel } from "./_components/section-label"
import { SecurityReport } from "./_components/security-report"

// webappanalyzer 아이콘은 app/icons/[name]/route.ts 가 GitHub 에서 받아 내보낸다
const iconUrl = (icon = "default.svg") => `/icons/${encodeURIComponent(icon)}`

function Banner() {
  return (
    <h1>
      <span className="sr-only">Stacks</span>
      <pre
        aria-hidden
        className="font-[family-name:Menlo,Consolas,'DejaVu_Sans_Mono',monospace] text-[min(2.4vw,13px)] leading-[1.1] whitespace-pre select-none"
      >
        {BANNER.map((line, row) => (
          <span key={row} className="block">
            {line === "" && " "}
            {line.split(/(█+)/).map((part, i) =>
              i % 2 ? (
                <span
                  key={i}
                  className="animate-[banner-fill_180ms_ease-out_both] text-foreground motion-reduce:animate-none"
                  style={{ animationDelay: `${50 + row * 20}ms` }}
                >
                  {part}
                </span>
              ) : (
                <span key={i} className="text-muted-foreground">
                  {part}
                </span>
              )
            )}
          </span>
        ))}
      </pre>
    </h1>
  )
}

const API_ENDPOINTS = [
  "/api/analyze",
  "/api/stack",
  "/api/metadata",
  "/api/security",
]

// 같은 분석을 JSON 으로 받는 공개 API 안내 (lib/api.ts)
function ApiUsage() {
  return (
    <div className="flex flex-col gap-3 text-sm text-muted-foreground">
      <p>The same analysis is available over a public REST API.</p>
      <pre className="overflow-x-auto rounded-lg border bg-muted/40 px-4 py-3 font-mono text-xs leading-relaxed text-foreground">
        {API_ENDPOINTS.map((path) => (
          <span key={path} className="block">
            <span className="text-muted-foreground">GET</span> {path}
            <span className="text-muted-foreground">?url=vercel.com</span>
          </span>
        ))}
      </pre>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tracking-wide uppercase">
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="text-foreground underline-offset-4 hover:underline"
        >
          API docs →
        </a>
      </div>
    </div>
  )
}

// 태그라인을 배너와 좌우 폭이 똑같게 그린다. 글꼴마다 글자 폭이 달라 CSS 로는 정확히 맞출 수 없어서,
// SVG textLength 로 글자 간격을 늘려 viewBox 폭을 꽉 채우고 SVG 는 배너 폭으로 늘인다 (w-0 min-w-full: 열 폭 계산에는 끼지 않고 배너 폭만 따른다)
function Tagline() {
  return (
    <p>
      <span className="sr-only">The web technology profiler</span>
      <svg
        aria-hidden
        viewBox="0 0 1000 42"
        className="block w-0 min-w-full overflow-visible font-mono select-none"
      >
        <text
          x="0"
          y="41.5"
          fontSize="58"
          textLength="1000"
          lengthAdjust="spacing"
          fill="currentColor"
        >
          THE WEB TECHNOLOGY PROFILER
        </text>
      </svg>
    </p>
  )
}

function Hero() {
  return (
    <section className="grid items-start gap-10 md:grid-cols-[auto_1fr] md:gap-16">
      {/* w-fit: 배너 폭이 이 열의 폭을 정하고, 태그라인은 그 폭에 맞춘다 */}
      <div className="flex w-fit flex-col gap-4">
        <Banner />
        <Tagline />
      </div>
      <div className="flex flex-col gap-6">
        <p className="text-xl leading-snug text-balance text-muted-foreground [view-transition-name:hero-description] md:text-2xl">
          Enter a URL to uncover the frameworks, hosting, analytics and CDNs
          behind any site. Matched against thousands of webappanalyzer
          fingerprints across HTML, headers, cookies and DNS.
        </p>
        <Separator />
        <ApiUsage />
      </div>
    </section>
  )
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-6 pt-8 pb-16">
      {/* useSearchParams 는 요청 시점 데이터라 Suspense 가 필요하다. 정적 셸에는 히어로를 그대로 보여준다 */}
      <Suspense fallback={<Hero />}>
        <HideWhileAnalyzing>
          <Hero />
        </HideWhileAnalyzing>
      </Suspense>

      {/* 히어로가 사라질 때 입력창이 순간이동하지 않고 위로 미끄러지도록 감싼다 */}
      <ViewTransition>
        <section>
          <SectionLabel>Try it now</SectionLabel>
          <AnalyzeForm />

          {/* 분석 전에만 예시 사이트를 보여준다. 정적 셸에는 목록을 그대로 둔다 */}
          <Suspense fallback={<PopularSites />}>
            <HideWhileAnalyzing>
              <PopularSites />
            </HideWhileAnalyzing>
          </Suspense>

          {/* 분석 중 문구가 input 바로 아래에 붙도록 결과도 이 section 안에 둔다 */}
          {/* searchParams 는 요청 시점 데이터라 Suspense 안에서만 읽는다 (cacheComponents) */}
          <Suspense>
            <Results searchParams={searchParams} />
          </Suspense>
        </section>
      </ViewTransition>
    </main>
  )
}

async function Results({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { url } = await searchParams
  if (typeof url !== "string" || !url) return null

  // key 로 URL 이 바뀔 때마다 Suspense 를 새로 만들어, 재검색 중에도 스켈레톤을 보여준다
  return (
    <Suspense key={url} fallback={<ResultsSkeleton url={url} />}>
      <div className="mt-16">
        <Analysis url={url} />
      </div>
    </Suspense>
  )
}

async function Analysis({ url }: { url: string }) {
  let result
  try {
    result = await analyzeSite(url)
  } catch (e) {
    return (
      <Alert variant="destructive">
        <IconAlertTriangle />
        <AlertTitle>Request failed</AlertTitle>
        <AlertDescription className="font-mono break-all">
          {String(e)}
        </AlertDescription>
      </Alert>
    )
  }

  const { technologies: techs, metadata, security, blocked } = result
  const site = techs.filter((t) => !t.dnsOnly)
  const dns = techs.filter((t) => t.dnsOnly)

  return (
    <div className="flex flex-col gap-16">
      {blocked && <BlockedNotice blocked={blocked} />}
      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <SectionLabel className="mb-0">
            Detected on <span className="text-muted-foreground">{url}</span> (
            {site.length})
          </SectionLabel>
          <ViewToggle />
        </div>
        {site.length > 0 ? (
          <TechResults techs={site} />
        ) : (
          <NothingFound url={url} />
        )}
      </section>
      {dns.length > 0 && (
        <section>
          <SectionLabel>From DNS records ({dns.length})</SectionLabel>
          <p className="-mt-2 mb-4 text-sm text-muted-foreground">
            Found in the domain&apos;s MX and TXT records. These are more likely
            services the organization uses than part of the site itself.
          </p>
          <TechResults techs={dns} />
        </section>
      )}
      {/* 탐지된 기술이 없어도 메타데이터와 보안 점검은 보여준다 */}
      <MetadataReport metadata={metadata} />
      <SecurityReport security={security} />
    </div>
  )
}

// 봇 차단 페이지를 분석했을 때: 결과가 실제 사이트가 아니라 차단 페이지 기준이라는 걸 먼저 알린다
function BlockedNotice({ blocked }: { blocked: Blocked }) {
  return (
    <Alert>
      <IconShieldX />
      <AlertTitle>
        {blocked.vendor
          ? `Blocked by ${blocked.vendor}: results are incomplete`
          : "Results may be incomplete"}
      </AlertTitle>
      <AlertDescription>
        <p>{blocked.reason}</p>
        <p>
          Everything below describes that page, not the site itself, so most of
          its stack (frameworks, analytics, ads) is likely missing. Bot
          protection like this only lets real browsers through, which a
          server-side analyzer can&apos;t fully imitate.
        </p>
      </AlertDescription>
    </Alert>
  )
}

function NothingFound({ url }: { url: string }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconWorldOff />
        </EmptyMedia>
        <EmptyTitle>No technologies detected</EmptyTitle>
        <EmptyDescription>
          Nothing on {url} matched a known fingerprint.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

// 테이블/그리드 둘 다 서버에서 그려 두고, 클라이언트 토글이 어느 쪽을 보일지 고른다
function TechResults({ techs }: { techs: Detected[] }) {
  return (
    <ResultsView
      table={<TechTable techs={techs} />}
      grid={<TechGrid techs={techs} />}
    />
  )
}

function TechName({ tech: t }: { tech: Detected }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {t.website ? (
        <a
          href={t.website}
          target="_blank"
          rel="noreferrer"
          className="font-semibold hover:underline"
        >
          {t.name}
        </a>
      ) : (
        <span className="font-semibold">{t.name}</span>
      )}
      {t.version && (
        <span className="font-mono text-muted-foreground">{t.version}</span>
      )}
      {t.confidence < 100 && <Badge variant="outline">{t.confidence}%</Badge>}
    </div>
  )
}

function TechIcon({ tech }: { tech: Detected }) {
  return (
    // SVG 는 next/image 로도 최적화되지 않으므로 그냥 img 를 쓴다
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={iconUrl(tech.icon)}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      className="size-9 shrink-0 object-contain"
    />
  )
}

function TechGrid({ techs }: { techs: Detected[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {techs.map((t) => (
        <li
          key={t.name}
          className="flex flex-col gap-3 rounded-lg border p-4 transition-colors hover:bg-muted/50"
        >
          <div className="flex items-start gap-3">
            <TechIcon tech={t} />
            <div className="min-w-0 flex-1">
              <TechName tech={t} />
            </div>
          </div>
          <p className="font-mono text-xs break-all text-muted-foreground">
            {t.evidence}
          </p>
          <div className="mt-auto flex flex-wrap gap-1">
            <Categories categories={t.categories} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function TechTable({ techs }: { techs: Detected[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="font-mono uppercase hover:bg-transparent">
          <TableHead className="w-12 text-muted-foreground">Logo</TableHead>
          <TableHead className="text-muted-foreground">Stack</TableHead>
          <TableHead className="hidden text-right text-muted-foreground md:table-cell">
            Category
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {techs.map((t) => (
          <TableRow key={t.name}>
            <TableCell className="py-3 align-top">
              <TechIcon tech={t} />
            </TableCell>
            <TableCell className="py-4 whitespace-normal">
              <TechName tech={t} />
              <p className="mt-1 font-mono text-xs break-all text-muted-foreground">
                {t.evidence}
              </p>
              <div className="mt-2 flex flex-wrap gap-1 md:hidden">
                <Categories categories={t.categories} />
              </div>
            </TableCell>
            <TableCell className="hidden py-4 align-top md:table-cell">
              <div className="flex flex-wrap justify-end gap-1">
                <Categories categories={t.categories} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Categories({ categories }: { categories: string[] }) {
  return categories.map((c) => (
    <Badge key={c} variant="secondary">
      {c}
    </Badge>
  ))
}

function ResultsSkeleton({ url }: { url: string }) {
  return (
    <div aria-busy aria-label="Analyzing">
      <AnalyzingStatus />
      {/* 실제 결과와 같은 자리에 토글을 둬서, 결과가 도착해도 헤더가 흔들리지 않게 한다 */}
      <div className="mt-12 mb-4 flex items-center justify-between gap-4">
        <SectionLabel className="mb-0">
          Detected on <span className="text-muted-foreground">{url}</span> (
          {/* h2 안에는 div 를 둘 수 없어 Skeleton 과 같은 스타일의 span 을 쓴다 */}
          <span className="inline-block h-3.5 w-5 animate-pulse rounded-sm bg-muted align-middle" />
          )
        </SectionLabel>
        <ViewToggle />
      </div>
      <ResultsView table={<TableSkeleton />} grid={<GridSkeleton />} />
    </div>
  )
}

const SKELETON_COUNT = 6

function TableSkeleton() {
  return (
    <div className="flex flex-col">
      {Array.from({ length: SKELETON_COUNT }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b py-4">
          <Skeleton className="size-4" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <Skeleton className="hidden h-5 w-24 md:block" />
        </div>
      ))}
    </div>
  )
}

// TechGrid 카드와 같은 틀(아이콘+이름, 근거, 카테고리)을 따른다
function GridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: SKELETON_COUNT }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-9 shrink-0" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <div className="flex gap-1">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-12" />
          </div>
        </div>
      ))}
    </div>
  )
}
