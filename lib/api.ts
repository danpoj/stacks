// 공개 REST API (Hono). app/api/[[...route]]/route.ts 가 /api/* 요청을 전부 이 앱으로 넘긴다.
// - GET /api/analyze?url=...  분석 결과(JSON): 기술 스택 + 메타데이터 + 보안 점검
// - GET /api/stack?url=...    기술 스택만
// - GET /api/metadata?url=... 메타데이터만 (HTML 과 manifest 정도만 받아서 빠르다)
// - GET /api/security?url=... 보안 헤더·쿠키 점검만 (HTML 하나만 받아서 빠르다)
// - POST /api/stack           브라우저(크롬 확장)가 보낸 페이지 스냅샷으로 기술 스택 탐지
// - GET /api/stack/globals    스냅샷에 담을 전역 변수 경로와 값을 보낼 쿠키 이름 목록
// - GET /api/openapi.json     OpenAPI 3.1 스펙 (라우트 정의에서 자동 생성)
// - GET /api/docs             Scalar 문서 UI

import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi"
import { Scalar } from "@scalar/hono-api-reference"
import { cors } from "hono/cors"

import {
  analyzeMetadata,
  analyzeSecurity,
  analyzeSite,
  analyzeSnapshot,
  detectStack,
  cookieValueNames,
  jsGlobals,
} from "@/lib/detect"

// ---------- 스키마 ----------

// detect 의 collect 와 같은 규칙: 스킴이 없으면 https:// 를 붙인다
const isUrl = (input: string) => {
  try {
    const url = new URL(
      /^https?:\/\//i.test(input) ? input : `https://${input}`
    )
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".")
  } catch {
    return false
  }
}

const AnalyzeQuery = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .refine(isUrl, "Not a valid http(s) URL or domain")
    .openapi({
      param: { name: "url", in: "query" },
      description:
        "Site to analyze. If the scheme is omitted, https:// is used.",
      example: "vercel.com",
    }),
})

const Technology = z
  .object({
    name: z.string().openapi({ example: "Next.js" }),
    categories: z
      .array(z.string())
      .openapi({ example: ["JavaScript frameworks"] }),
    version: z.string().optional().openapi({ example: "15.3.0" }),
    confidence: z.number().int().min(0).max(100).openapi({ example: 100 }),
    evidence: z
      .string()
      .openapi({ description: "The first signal that matched" }),
    website: z.string().optional(),
    icon: z.string().optional().openapi({
      description: "Icon file name. The image is served at /icons/{icon}.",
      example: "Next.js.svg",
    }),
    dnsOnly: z.boolean().openapi({
      description:
        "Detected only from DNS records: likely a service the organization uses rather than part of the site itself",
    }),
  })
  .openapi("Technology")

const MetaCheck = z
  .object({
    id: z.string().openapi({ example: "title" }),
    label: z.string().openapi({ example: "Title" }),
    status: z.enum(["pass", "warn", "fail"]),
    detail: z.string().openapi({ example: "42 characters." }),
  })
  .openapi("MetaCheck")

const Metadata = z
  .object({
    url: z.string().openapi({ description: "Final URL after redirects" }),
    title: z.string().optional(),
    description: z.string().optional(),
    canonical: z.string().optional(),
    lang: z.string().optional(),
    charset: z.string().optional(),
    viewport: z.string().optional(),
    robots: z.string().optional().openapi({
      description: '<meta name="robots"> combined with the X-Robots-Tag header',
    }),
    themeColor: z.string().optional(),
    manifest: z.string().optional(),
    webManifest: z
      .object({
        error: z.string().optional().openapi({
          description: "Why the linked manifest could not be read",
          example: "HTTP 404",
        }),
        name: z.string().optional(),
        icons: z.array(
          z.object({
            src: z.string(),
            sizes: z.string().optional(),
            purpose: z.string().optional(),
          })
        ),
      })
      .optional()
      .openapi({
        description: "The linked web app manifest, fetched and parsed",
      }),
    icons: z.array(
      z.object({
        rel: z.string(),
        href: z.string(),
        sizes: z.string().optional(),
      })
    ),
    faviconIco: z.boolean().optional().openapi({
      description:
        'Whether /favicon.ico is served. Only checked when the page has no <link rel="icon">',
    }),
    openGraph: z
      .record(z.string(), z.string())
      .openapi({ example: { "og:title": "Vercel", "og:type": "website" } }),
    twitter: z
      .record(z.string(), z.string())
      .openapi({ example: { "twitter:card": "summary_large_image" } }),
    alternates: z.array(z.object({ hreflang: z.string(), href: z.string() })),
    headings: z.object({
      h1: z.array(z.string()),
      counts: z
        .array(z.number().int())
        .openapi({ description: "Number of h1 to h6 elements, in order" }),
    }),
    structuredData: z.object({
      types: z.array(z.string()).openapi({
        description: "JSON-LD @type values",
        example: ["Organization"],
      }),
      invalid: z
        .number()
        .int()
        .openapi({ description: "JSON-LD blocks that failed to parse" }),
    }),
    images: z.object({
      total: z.number().int(),
      missingAlt: z.number().int(),
    }),
    checks: z.array(MetaCheck),
  })
  .openapi("Metadata")

const Security = z
  .object({
    url: z.string().openapi({ description: "Final URL after redirects" }),
    https: z.boolean(),
    grade: z.enum(["A+", "A", "B", "C", "D", "F"]).openapi({ example: "A" }),
    score: z.number().int().min(0).max(100).openapi({
      description:
        "100 minus the weight of each failed check and half the weight of each warning",
      example: 88,
    }),
    headers: z
      .array(z.object({ name: z.string(), value: z.string() }))
      .openapi({
        description: "Security-related response headers that were sent",
        example: [{ name: "x-frame-options", value: "DENY" }],
      }),
    checks: z.array(MetaCheck),
    cookies: z.array(
      z.object({
        name: z.string(),
        secure: z.boolean(),
        httpOnly: z.boolean(),
        sameSite: z.string().optional(),
        issues: z.array(z.string()).openapi({ example: ["no HttpOnly"] }),
      })
    ),
  })
  .openapi("Security")

const Blocked = z
  .object({
    vendor: z.string().optional().openapi({ example: "DataDome" }),
    reason: z.string().openapi({
      example:
        "DataDome served a bot challenge page with HTTP 403 Forbidden instead of the real site.",
    }),
  })
  .optional()
  .openapi("Blocked", {
    description:
      "Present when the site answered with a bot challenge, block or error page instead of the real page. Results then describe that page, so most of the site's stack is likely missing.",
  })

const AnalyzeResult = z
  .object({
    url: z.string(),
    blocked: Blocked,
    technologies: z.array(Technology),
    metadata: Metadata,
    security: Security,
  })
  .openapi("AnalyzeResult")

const StackResult = z
  .object({
    url: z.string(),
    blocked: Blocked,
    technologies: z.array(Technology),
  })
  .openapi("StackResult")

const MetadataResult = z
  .object({
    url: z.string(),
    blocked: Blocked,
    metadata: Metadata,
  })
  .openapi("MetadataResult")

const SecurityResult = z
  .object({
    url: z.string(),
    blocked: Blocked,
    security: Security,
  })
  .openapi("SecurityResult")

const ErrorBody = z.object({ error: z.string() }).openapi("Error")

// 크롬 확장이 보내는 페이지 스냅샷.
// 광고 스크립트 URL 처럼 한 항목만 유난히 길어도 요청 전체를 거절하지 않도록, 여기서는 형태만 검사하고
// 너무 긴 항목은 analyzeSnapshot 이 버리거나 자른다. 전체 크기는 Vercel 요청 본문 한도(4.5MB)가 막는다
const Snapshot = z
  .object({
    url: z
      .string()
      .max(8192)
      .refine(
        (s) => /^https?:\/\//i.test(s) && URL.canParse(s),
        "Not an http(s) URL"
      )
      .openapi({ example: "https://www.nytimes.com/" }),
    html: z.string().max(4_000_000).openapi({
      description: "The rendered DOM (document.documentElement.outerHTML)",
    }),
    headers: z.record(z.string(), z.string()).openapi({
      description: "Response headers of the document",
      example: { server: "Fastly" },
    }),
    cookies: z
      .record(z.string(), z.string())
      .openapi({
        description:
          "Cookies readable from document.cookie. Send the value only for the names listed by /api/stack/globals and an empty string for the rest: most rules only check that a cookie exists.",
        example: { _ga: "", pll_language: "en" },
      }),
    scriptSrc: z.array(z.string()).max(5000).openapi({
      description:
        "Script URLs loaded by the page, including ones added after load. Entries that aren't http(s) URLs or are longer than 2048 characters are ignored.",
    }),
    xhr: z
      .array(z.string())
      .max(5000)
      .openapi({
        description: "Hostnames the page sent XHR / fetch requests to",
        example: ["ib.adnxs.com"],
      }),
    js: z.record(z.string(), z.string()).openapi({
      description:
        "Values of the paths from /api/stack/globals that exist on the page",
      example: { "pbjs.version": "v11.22.0" },
    }),
  })
  .openapi("Snapshot")

const GlobalsResult = z
  .object({
    globals: z.array(z.string()).openapi({ example: ["pbjs.version"] }),
    cookies: z.array(z.string()).openapi({
      description:
        "Lowercase cookie names whose value fingerprints check. Other cookies are matched by name alone",
      example: ["pll_language"],
    }),
  })
  .openapi("GlobalsResult")

// ---------- 라우트 ----------

// 모든 라우트가 같은 쿼리와 에러 응답을 쓴다
const route = <S extends z.ZodType>(opts: {
  path: string
  summary: string
  description: string
  schema: S
}) =>
  createRoute({
    method: "get",
    path: opts.path,
    summary: opts.summary,
    description: opts.description,
    request: { query: AnalyzeQuery },
    responses: {
      200: {
        content: { "application/json": { schema: opts.schema } },
        description: "Analysis result",
      },
      400: {
        content: { "application/json": { schema: ErrorBody } },
        description: "Invalid url",
      },
      502: {
        content: { "application/json": { schema: ErrorBody } },
        description: "Could not fetch the target site",
      },
    },
  })

const STACK_DESCRIPTION =
  "Detects the technologies a site uses from its HTML, response headers, cookies, JS/CSS files and DNS records. Results are sorted by category priority, most important first."
const METADATA_DESCRIPTION =
  "Returns the page's metadata (title, description, canonical, Open Graph, X/Twitter cards, JSON-LD, headings, icons and the web app manifest) with SEO checks."

const SECURITY_DESCRIPTION =
  "Checks the page's security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, COOP), version disclosure and cookie flags, and grades the result from A+ to F."

const analyzeRoute = route({
  path: "/analyze",
  summary: "Analyze a site's tech stack, metadata and security headers",
  description: `${STACK_DESCRIPTION} Also includes the page's metadata and security check, the same as /metadata and /security. The page is fetched once for all three.`,
  schema: AnalyzeResult,
})

const stackRoute = route({
  path: "/stack",
  summary: "Detect a site's tech stack",
  description: STACK_DESCRIPTION,
  schema: StackResult,
})

const metadataRoute = route({
  path: "/metadata",
  summary: "Read a site's metadata",
  description: `${METADATA_DESCRIPTION} Only the HTML document is fetched, so this is much faster than /analyze or /stack.`,
  schema: MetadataResult,
})

const securityRoute = route({
  path: "/security",
  summary: "Check a site's security headers",
  description: `${SECURITY_DESCRIPTION} Only the HTML document is fetched, so this is much faster than /analyze or /stack.`,
  schema: SecurityResult,
})

const snapshotRoute = createRoute({
  method: "post",
  path: "/stack",
  summary: "Detect a site's tech stack from a browser snapshot",
  description:
    "Detects technologies from a page already rendered in a browser, as captured by the Stacks Chrome extension. Unlike GET /stack this sees scripts added after load, JavaScript globals and XHR requests, and isn't affected by bot protection. JS and CSS files listed by the snapshot are fetched by the server.",
  request: {
    body: { content: { "application/json": { schema: Snapshot } } },
  },
  responses: {
    200: {
      content: { "application/json": { schema: StackResult } },
      description: "Analysis result",
    },
    400: {
      content: { "application/json": { schema: ErrorBody } },
      description: "Invalid snapshot",
    },
  },
})

const globalsRoute = createRoute({
  method: "get",
  path: "/stack/globals",
  summary: "List the globals and cookie values a snapshot should read",
  description:
    "Property paths on window (for example pbjs.version) that fingerprints check, and the cookies whose value they check. A snapshot reports the value of each global that exists on the page, and cookie values only for the listed cookies.",
  responses: {
    200: {
      content: { "application/json": { schema: GlobalsResult } },
      description: "Global variable paths and cookie names",
    },
  },
})

export const app = new OpenAPIHono({
  // 검증 실패를 다른 에러와 같은 { error } 형태로 돌려준다
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json(
        { error: result.error.issues.map((i) => i.message).join(", ") },
        400
      )
    }
  },
}).basePath("/api")

app.use("*", cors())

app.openapi(analyzeRoute, async (c) => {
  const { url } = c.req.valid("query")
  try {
    const { technologies, metadata, security, blocked } = await analyzeSite(url)
    return c.json({ url, blocked, technologies, metadata, security }, 200)
  } catch (e) {
    return c.json({ error: String(e) }, 502)
  }
})

app.openapi(stackRoute, async (c) => {
  const { url } = c.req.valid("query")
  try {
    const { technologies, blocked } = await detectStack(url)
    return c.json({ url, blocked, technologies }, 200)
  } catch (e) {
    return c.json({ error: String(e) }, 502)
  }
})

app.openapi(snapshotRoute, async (c) => {
  const snapshot = c.req.valid("json")
  const technologies = await analyzeSnapshot(snapshot)
  return c.json({ url: snapshot.url, technologies }, 200)
})

app.openapi(globalsRoute, (c) => {
  // 규칙 데이터는 배포 때만 바뀌므로 하루 동안 캐시해도 된다
  c.header("cache-control", "public, max-age=86400")
  return c.json({ globals: jsGlobals(), cookies: cookieValueNames() }, 200)
})

app.openapi(metadataRoute, async (c) => {
  const { url } = c.req.valid("query")
  try {
    const { metadata, blocked } = await analyzeMetadata(url)
    return c.json({ url, blocked, metadata }, 200)
  } catch (e) {
    return c.json({ error: String(e) }, 502)
  }
})

app.openapi(securityRoute, async (c) => {
  const { url } = c.req.valid("query")
  try {
    const { security, blocked } = await analyzeSecurity(url)
    return c.json({ url, blocked, security }, 200)
  } catch (e) {
    return c.json({ error: String(e) }, 502)
  }
})

app.doc31("/openapi.json", (c) => ({
  openapi: "3.1.0",
  info: {
    title: "Stacks API",
    version: "1.0.0",
    description:
      "Uncover the frameworks, hosting, analytics and CDNs behind any website, and check its metadata and security headers.",
  },
  servers: [{ url: new URL(c.req.url).origin }],
}))

app.get(
  "/docs",
  Scalar({
    url: "/api/openapi.json",
    pageTitle: "Stacks API",
    darkMode: true,
  })
)

app.notFound((c) => c.json({ error: "Not found" }, 404))

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: "Internal Server Error" }, 500)
})
