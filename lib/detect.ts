// webappanalyzer(Wappalyzer 포크) 핑거프린트로 웹사이트가 쓰는 기술을 찾아낸다.
// 규칙 데이터: lib/technologies.json (scripts/build-technologies.ts 로 생성, GPL-3.0)
// 보완 규칙: lib/custom-technologies.ts
//
// 서버 분석(analyzeSite 등)은 브라우저를 띄우지 않고 HTML, 응답 헤더, JS/CSS 파일, DNS만 본다.
// 실행 중인 JS 를 봐야 하는 js / xhr 필드는 크롬 확장이 보낸 페이지 스냅샷(analyzeSnapshot)에서만 쓴다.
// dom 의 properties, certIssuer / probe / robots 는 어느 쪽에서도 쓰지 않는다.

import {
  resolveCname,
  resolveMx,
  resolveNs,
  resolveSoa,
  resolveTxt,
} from "node:dns/promises"

import * as cheerio from "cheerio"

import { detectBlocked, type Blocked } from "./blocked"
import { CUSTOM } from "./custom-technologies"
import { probeAppIcons, type AppIcons } from "./app-icons"
import { extractMetadata, type Metadata } from "./metadata"
import { extractSecurity, type Security } from "./security"
import data from "./technologies.json"

// ---------- 규칙 데이터 형식 (webappanalyzer/schema.json 참고) ----------

type StrOrArr = string | string[]
type DomSpec = {
  exists?: string
  text?: string
  attributes?: Record<string, string>
  properties?: Record<string, string>
}
export type RawTech = {
  cats?: number[]
  website?: string
  icon?: string
  headers?: Record<string, StrOrArr>
  cookies?: Record<string, StrOrArr>
  meta?: Record<string, StrOrArr>
  dns?: Record<string, StrOrArr>
  html?: StrOrArr
  text?: StrOrArr
  css?: StrOrArr
  url?: StrOrArr
  scriptSrc?: StrOrArr
  scripts?: StrOrArr
  dom?: StrOrArr | Record<string, DomSpec>
  js?: Record<string, StrOrArr>
  xhr?: StrOrArr
  implies?: StrOrArr
  requires?: StrOrArr
  requiresCategory?: number | number[]
  excludes?: StrOrArr
}

// ---------- 패턴 컴파일 ----------

// "정규식\;confidence:50\;version:\1" 형식
type Pattern = { regex: RegExp; confidence: number; version: string }
type Keyed = { key: string; patterns: Pattern[] }
type DomRule = {
  selector: string
  exists?: Pattern
  text?: Pattern
  attributes: Keyed[]
}
type Tech = {
  name: string
  cats: number[]
  website?: string
  icon?: string
  url: Pattern[]
  html: Pattern[]
  text: Pattern[]
  css: Pattern[]
  scriptSrc: Pattern[]
  scripts: Pattern[]
  headers: Keyed[]
  cookies: Keyed[]
  meta: Keyed[]
  dns: Keyed[]
  dom: DomRule[]
  js: Keyed[]
  xhr: Pattern[]
  implies: { name: string; confidence: number; version: string }[]
  requires: string[]
  requiresCategory: number[]
  excludes: string[]
}

const arr = <T>(v: T | T[] | undefined): T[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v]

function parseTags(raw: string) {
  const [value, ...tags] = raw.split("\\;")
  let confidence = 100
  let version = ""
  for (const tag of tags) {
    const i = tag.indexOf(":")
    const key = tag.slice(0, i)
    const val = tag.slice(i + 1)
    if (key === "confidence") confidence = Number(val) || 0
    else if (key === "version") version = val
  }
  return { value, confidence, version }
}

function pattern(raw: string): Pattern | null {
  const { value, confidence, version } = parseTags(raw)
  try {
    return { regex: new RegExp(value, "i"), confidence, version }
  } catch {
    return null // 자바스크립트 정규식으로 해석되지 않는 일부 패턴은 건너뛴다
  }
}

const patterns = (v: StrOrArr | undefined) =>
  arr(v).flatMap((p) => pattern(p) ?? [])

const keyed = (v: Record<string, StrOrArr> | undefined): Keyed[] =>
  Object.entries(v ?? {}).map(([key, p]) => ({
    key: key.toLowerCase(),
    patterns: patterns(p),
  }))

function domRules(v: RawTech["dom"]): DomRule[] {
  if (v === undefined) return []
  if (typeof v === "string" || Array.isArray(v))
    return arr(v).map((selector) => ({
      selector,
      exists: pattern("")!,
      attributes: [],
    }))
  return Object.entries(v).flatMap(([selector, spec]) => {
    const rule: DomRule = {
      selector,
      exists:
        spec.exists !== undefined
          ? (pattern(spec.exists) ?? undefined)
          : undefined,
      text:
        spec.text !== undefined ? (pattern(spec.text) ?? undefined) : undefined,
      attributes: keyed(spec.attributes),
    }
    // properties(실행 중인 DOM 객체 속성)만 있는 규칙은 서버에서 확인할 수 없다
    return rule.exists || rule.text || rule.attributes.length ? [rule] : []
  })
}

function compile(name: string, t: RawTech): Tech {
  return {
    name,
    cats: t.cats ?? [],
    website: t.website,
    icon: t.icon,
    url: patterns(t.url),
    html: patterns(t.html),
    text: patterns(t.text),
    css: patterns(t.css),
    scriptSrc: patterns(t.scriptSrc),
    scripts: patterns(t.scripts),
    headers: keyed(t.headers),
    cookies: keyed(t.cookies),
    meta: keyed(t.meta),
    dns: keyed(t.dns).map((k) => ({ ...k, key: k.key.toUpperCase() })),
    dom: domRules(t.dom),
    // 전역 변수 경로는 대소문자를 구분하므로 keyed() 처럼 소문자로 바꾸지 않는다
    js: Object.entries(t.js ?? {}).map(([key, p]) => ({
      key,
      patterns: patterns(p),
    })),
    xhr: patterns(t.xhr),
    implies: arr(t.implies).map((s) => {
      const { value, confidence, version } = parseTags(s)
      return { name: value, confidence, version }
    }),
    requires: arr(t.requires),
    requiresCategory: arr(t.requiresCategory),
    excludes: arr(t.excludes),
  }
}

// 같은 이름이 있으면 패턴을 합친다 (보완 규칙이 원본 규칙을 대체하지 않고 더해지도록)
function mergeRaw(a: RawTech, b: RawTech): RawTech {
  const out: Record<string, unknown> = { ...a }
  for (const [k, v] of Object.entries(b)) {
    const prev = out[k]
    if (prev === undefined) out[k] = v
    else if (k === "cats")
      out[k] = [...new Set([...arr(prev as number[]), ...arr(v as number[])])]
    else if (typeof v === "string" || Array.isArray(v)) {
      if (typeof prev === "object" && !Array.isArray(prev)) {
        // dom 처럼 객체/배열 두 형식이 섞이는 경우
        out[k] = {
          ...(prev as object),
          ...Object.fromEntries(
            arr(v as StrOrArr).map((s) => [s, { exists: "" }])
          ),
        }
      } else out[k] = [...arr(prev as StrOrArr), ...arr(v as StrOrArr)]
    } else if (typeof v === "object") {
      const base: Record<string, unknown> = Array.isArray(prev)
        ? Object.fromEntries(prev.map((s) => [s, { exists: "" }]))
        : { ...(prev as object) }
      for (const [key, val] of Object.entries(v)) {
        const old = base[key]
        const isPat = (x: unknown) => typeof x === "string" || Array.isArray(x)
        base[key] =
          isPat(old) && isPat(val)
            ? [...arr(old as StrOrArr), ...arr(val as StrOrArr)]
            : val
      }
      out[k] = base
    } else out[k] = v
  }
  return out as RawTech
}

const RAW = data as unknown as {
  categories: Record<string, { name: string; priority: number }>
  technologies: Record<string, RawTech>
}

// footer 등에 보여줄 원본 데이터 규모 (직접 작성한 보완 규칙은 제외)
export const fingerprintStats = {
  technologies: Object.keys(RAW.technologies).length,
  categories: Object.keys(RAW.categories).length,
}

let compiled: { list: Tech[]; byName: Map<string, Tech> } | undefined
function technologies() {
  if (!compiled) {
    const raw = { ...RAW.technologies }
    for (const [name, t] of Object.entries(CUSTOM))
      raw[name] = raw[name] ? mergeRaw(raw[name], t) : t
    const list = Object.entries(raw).map(([name, t]) => compile(name, t))
    compiled = { list, byName: new Map(list.map((t) => [t.name, t])) }
  }
  return compiled
}

// ---------- 페이지 수집 ----------

type Asset = { url: string; text: string }
type Page = {
  url: string
  html: string
  text: string
  headers: Map<string, string[]>
  cookies: Map<string, string[]>
  meta: Map<string, string[]>
  dns: Map<string, string[]>
  scriptSrc: string[]
  scripts: Asset[] // 외부 JS 파일 + 인라인 <script>
  css: Asset[] // 외부 CSS 파일 + 인라인 <style>
  // 아래 둘은 브라우저(크롬 확장)에서 받은 스냅샷에만 있다. 서버 수집에서는 비어 있다
  js: Map<string, string[]> // 전역 변수 경로 → 값 (예: "pbjs.version" → "v11.22.0")
  xhr: string[] // XHR / fetch 요청을 보낸 호스트 이름
  // Set-Cookie 원문 (보안 점검용)
  setCookies: string[]
  // 메타데이터 아이콘 점검용. collect 에 withAppIcons 를 줬을 때만 채운다
  appIcons: AppIcons
  // 봇 차단 페이지를 받았으면 그 근거
  blocked?: Blocked
  $: cheerio.CheerioAPI
}

const MAX_ASSETS = 40
const MAX_ASSET_SIZE = 3_000_000 // 너무 큰 번들은 앞부분만 검사 (정규식 시간 제한용)
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

function get(url: string) {
  return fetch(url, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/xhtml+xml,*/*",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  })
}

function push(map: Map<string, string[]>, key: string, value: string) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

const toUrl = (input: string) =>
  /^https?:\/\//i.test(input) ? input : `https://${input}`

// HTML 문서와 응답 헤더만 받는다. 메타데이터·보안 분석은 여기까지만 필요하다
async function fetchDocument(url: string) {
  const res = await get(url)
  const html = await res.text()
  const headers = new Map<string, string[]>()
  res.headers.forEach((value, key) => push(headers, key.toLowerCase(), value))
  const setCookies = res.headers.getSetCookie()
  const blocked = detectBlocked(res.status, headers, html)
  return { res, html, headers, setCookies, blocked, $: cheerio.load(html) }
}

async function collect(
  input: string,
  { withAppIcons = false } = {}
): Promise<Page> {
  const url = toUrl(input)
  const [{ res, html, headers, setCookies, blocked, $ }, dns] =
    await Promise.all([fetchDocument(url), lookupDns(new URL(url).hostname)])

  const cookies = new Map<string, string[]>()
  for (const c of setCookies) {
    const [pair] = c.split(";")
    const i = pair.indexOf("=")
    push(
      cookies,
      pair.slice(0, i).trim().toLowerCase(),
      pair.slice(i + 1).trim()
    )
  }

  // manifest·favicon.ico 는 JS/CSS 와 함께 받아 전체 분석 시간이 늘지 않게 한다
  const [page, appIcons] = await Promise.all([
    buildPage({ url: res.url, html, headers, cookies, dns, $ }),
    withAppIcons ? probeAppIcons($, res.url, get) : {},
  ])
  return { ...page, setCookies, appIcons, blocked }
}

type PageParts = {
  url: string
  html: string
  headers: Map<string, string[]>
  cookies: Map<string, string[]>
  dns: Map<string, string[]>
  $: cheerio.CheerioAPI
  // 브라우저에서 관측한, HTML 에는 없던 스크립트 URL (태그 관리자가 나중에 넣은 것 등)
  extraScriptSrc?: string[]
  js?: Map<string, string[]>
  xhr?: string[]
}

// 서버 수집과 브라우저 스냅샷이 공통으로 쓰는 단계: HTML 을 읽고 JS/CSS 파일을 받아 Page 를 만든다
async function buildPage(
  parts: PageParts
): Promise<Omit<Page, "setCookies" | "appIcons" | "blocked">> {
  const { url, html, $ } = parts

  const meta = new Map<string, string[]>()
  $("meta").each((_, el) => {
    const key =
      $(el).attr("name") ?? $(el).attr("property") ?? $(el).attr("http-equiv")
    const content = $(el).attr("content")
    if (key && content !== undefined) push(meta, key.toLowerCase(), content)
  })

  const abs = (src: string) => {
    try {
      return new URL(src, url).href
    } catch {
      return null
    }
  }
  const urls = (selector: string, attr: string) =>
    $(selector)
      .map((_, el) => abs($(el).attr(attr)!))
      .get()
      .filter((s): s is string => !!s)
  const scriptSrc = [
    ...new Set([
      ...urls("script[src]", "src"),
      ...(parts.extraScriptSrc ?? []),
    ]),
  ]
  // Vite / SvelteKit 등은 번들을 <link rel="modulepreload"> 로 불러온다. 내용 검사(scripts)에만 쓴다
  const preloaded = urls(
    'link[rel="modulepreload"][href], link[rel="preload"][as="script"][href]',
    "href"
  )
  const cssHref = urls('link[rel~="stylesheet"][href]', "href")

  const [jsFiles, cssFiles] = await Promise.all([
    fetchAll([...new Set([...scriptSrc, ...preloaded])].slice(0, MAX_ASSETS)),
    fetchAll(cssHref.slice(0, MAX_ASSETS)),
  ])
  const inlineScripts = $("script:not([src])")
    .map((_, el) => ({ url: "inline script", text: $(el).text() }))
    .get()
    .filter((a) => a.text.trim())
  const inlineStyles = $("style")
    .map((_, el) => ({ url: "inline style", text: $(el).text() }))
    .get()

  // text 필드는 화면에 보이는 글자만 대상으로 한다
  const body = $("body").clone()
  body.find("script, style, noscript, template").remove()

  return {
    url,
    html,
    text: body.text().replace(/\s+/g, " "),
    headers: parts.headers,
    cookies: parts.cookies,
    meta,
    dns: parts.dns,
    scriptSrc,
    scripts: [...jsFiles, ...inlineScripts],
    css: [...cssFiles, ...inlineStyles],
    js: parts.js ?? new Map(),
    xhr: parts.xhr ?? [],
    $,
  }
}

async function fetchAll(urls: string[]): Promise<Asset[]> {
  const results = await Promise.allSettled(
    urls.map(async (url) => ({
      url,
      text: (await (await get(url)).text()).slice(0, MAX_ASSET_SIZE),
    }))
  )
  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
}

async function lookupDns(hostname: string) {
  const dns = new Map<string, string[]>()
  // 서브도메인이면 루트 도메인 레코드(MX, TXT 등)가 더 유용하므로 둘 다 본다
  const root = hostname.split(".").slice(-2).join(".")
  const hosts = [...new Set([hostname, root])]
  const tasks: [string, () => Promise<string[]>][] = hosts.flatMap((h) => [
    ["MX", async () => (await resolveMx(h)).map((r) => r.exchange)],
    ["TXT", async () => (await resolveTxt(h)).map((r) => r.join(""))],
    ["NS", () => resolveNs(h)],
    ["CNAME", () => resolveCname(h)],
    [
      "SOA",
      async () => {
        const s = await resolveSoa(h)
        return [`${s.nsname} ${s.hostmaster}`]
      },
    ],
  ])
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), 3000)
  )
  const results = await Promise.allSettled(
    tasks.map(([, fn]) => Promise.race([fn(), timeout]))
  )
  results.forEach((r, i) => {
    if (r.status === "fulfilled")
      for (const v of r.value) push(dns, tasks[i][0], v)
  })
  return dns
}

// ---------- 매칭 ----------

type Hit = {
  confidence: number
  version: string
  evidence: string
  dns?: boolean
}

// Wappalyzer 버전 문법: \1, \1?a:b, foo\1
function resolveVersion(template: string, m: RegExpMatchArray) {
  if (!template) return ""
  let out = template
  m.forEach((group, i) => {
    if (group && group.length > 15) return // 너무 긴 캡처는 버전이 아니라고 본다
    const ternary = new RegExp(`\\\\${i}\\?([^:]*):(.*)$`).exec(out)
    if (ternary) out = out.replace(ternary[0], group ? ternary[1] : ternary[2])
    out = out.trim().replaceAll(`\\${i}`, group ?? "")
  })
  return out.replace(/\\\d/g, "").trim()
}

const clip = (s: string, n = 80) => (s.length > n ? s.slice(0, n) + "…" : s)

function test(p: Pattern, value: string, label: string, hits: Hit[]) {
  const m = value.match(p.regex)
  if (!m) return false
  hits.push({
    confidence: p.confidence,
    version: resolveVersion(p.version, m),
    evidence: m[0] ? `${label}: ${clip(m[0])}` : label,
  })
  return true
}

function testKeyed(
  rules: Keyed[],
  values: Map<string, string[]>,
  label: string,
  hits: Hit[]
) {
  for (const { key, patterns } of rules) {
    for (const v of values.get(key) ?? []) {
      for (const p of patterns) if (test(p, v, `${label} ${key}`, hits)) break
    }
  }
}

const fileName = (url: string) => url.split(/[?#]/)[0].split("/").pop() || url

function analyze(t: Tech, page: Page): Hit[] {
  const hits: Hit[] = []

  for (const p of t.url) test(p, page.url, "url", hits)
  for (const p of t.html) test(p, page.html, "html", hits)
  for (const p of t.text) test(p, page.text, "text", hits)
  testKeyed(t.headers, page.headers, "header", hits)
  testKeyed(t.cookies, page.cookies, "cookie", hits)
  testKeyed(t.meta, page.meta, "meta", hits)
  const before = hits.length
  testKeyed(t.dns, page.dns, "dns", hits)
  for (const h of hits.slice(before)) h.dns = true

  for (const p of t.scriptSrc) {
    for (const src of page.scriptSrc) if (test(p, src, "script", hits)) break
  }
  for (const p of t.scripts) {
    for (const a of page.scripts)
      if (test(p, a.text, fileName(a.url), hits)) break
  }
  for (const p of t.css) {
    for (const a of page.css) if (test(p, a.text, fileName(a.url), hits)) break
  }
  testKeyed(t.js, page.js, "js", hits)
  for (const p of t.xhr) {
    for (const host of page.xhr) if (test(p, host, "xhr", hits)) break
  }

  for (const rule of t.dom) {
    let nodes
    try {
      nodes = page.$(rule.selector)
    } catch {
      continue // cheerio 가 지원하지 않는 선택자
    }
    if (nodes.length === 0) continue
    const label = `dom ${clip(rule.selector, 50)}`
    if (rule.exists)
      hits.push({
        confidence: rule.exists.confidence,
        version: "",
        evidence: label,
      })
    if (rule.text) {
      for (const el of nodes)
        if (test(rule.text, page.$(el).text(), label, hits)) break
    }
    for (const { key, patterns } of rule.attributes) {
      for (const el of nodes) {
        const v = page.$(el).attr(key)
        if (
          v !== undefined &&
          patterns.some((p) => test(p, v, `${label} [${key}]`, hits))
        )
          break
      }
    }
  }
  return hits
}

// ---------- 결과 정리 ----------

export type Detected = {
  name: string
  categories: string[]
  version?: string
  confidence: number
  evidence: string
  website?: string
  icon?: string
  // DNS 레코드(MX, TXT 인증 등)로만 확인됨: 사이트 자체가 아니라 그 조직이 쓰는 서비스일 가능성이 크다
  dnsOnly: boolean
}

// "1.2.10" > "1.2.9" 처럼 숫자 단위로 비교해서 가장 구체적인 버전을 고른다
function pickVersion(versions: string[]) {
  const num = (v: string) =>
    v
      .split(/[^\d]+/)
      .filter(Boolean)
      .map(Number)
  return versions.filter(Boolean).sort((a, b) => {
    const x = num(a)
    const y = num(b)
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] ?? -1) !== (y[i] ?? -1)) return (y[i] ?? -1) - (x[i] ?? -1)
    }
    return b.length - a.length
  })[0]
}

type Found = {
  confidence: number
  versions: string[]
  evidence: string[]
  dnsOnly: boolean
}

export type SiteAnalysis = {
  technologies: Detected[]
  metadata: Metadata
  security: Security
  blocked?: Blocked
}

// 페이지를 한 번만 받아서 기술 탐지, 메타데이터, 보안 점검에 함께 쓴다
export async function analyzeSite(input: string): Promise<SiteAnalysis> {
  const page = await collect(input, { withAppIcons: true })
  return {
    technologies: detect(page),
    metadata: extractMetadata(page.$, page.url, page.headers, page.appIcons),
    security: extractSecurity(page.$, page.url, page.headers, page.setCookies),
    blocked: page.blocked,
  }
}

// 기술 스택만: 기술 탐지에는 HTML, 헤더, JS/CSS, DNS 가 모두 필요하다
export async function detectStack(
  input: string
): Promise<{ technologies: Detected[]; blocked?: Blocked }> {
  const page = await collect(input)
  return { technologies: detect(page), blocked: page.blocked }
}

// 메타데이터만: HTML 과 아이콘 점검용 manifest·favicon.ico 만 받고 JS/CSS 파일과 DNS 조회는 건너뛰어 훨씬 빠르다
export async function analyzeMetadata(
  input: string
): Promise<{ metadata: Metadata; blocked?: Blocked }> {
  const { res, headers, blocked, $ } = await fetchDocument(toUrl(input))
  const appIcons = await probeAppIcons($, res.url, get)
  return { metadata: extractMetadata($, res.url, headers, appIcons), blocked }
}

// 보안 점검만: 메타데이터와 마찬가지로 HTML 문서의 응답 헤더만 있으면 된다
export async function analyzeSecurity(
  input: string
): Promise<{ security: Security; blocked?: Blocked }> {
  const { res, headers, setCookies, blocked, $ } = await fetchDocument(
    toUrl(input)
  )
  return { security: extractSecurity($, res.url, headers, setCookies), blocked }
}

// ---------- 브라우저 스냅샷 (크롬 확장) ----------

// 확장이 페이지에서 값을 읽어 올 전역 변수 경로 목록 (예: "pbjs.version")
let globals: string[] | undefined
export function jsGlobals(): string[] {
  globals ??= [
    ...new Set(technologies().list.flatMap((t) => t.js.map((k) => k.key))),
  ].sort()
  return globals
}

// 규칙이 값까지 보는 쿠키 이름 (소문자). 확장은 이 쿠키만 값을 보내고, 나머지는 이름만 보낸다.
// 대부분의 쿠키 규칙은 이름만 본다 (패턴이 비어 있다). 세션 쿠키 같은 값을 서버로 보내지 않기 위해서다
let cookieValues: string[] | undefined
export function cookieValueNames(): string[] {
  cookieValues ??= [
    ...new Set(
      technologies().list.flatMap((t) =>
        t.cookies
          .filter((k) => k.patterns.some((p) => p.regex.source !== "(?:)"))
          .map((k) => k.key)
      )
    ),
  ].sort()
  return cookieValues
}

// 사용자 브라우저에서 이미 렌더링된 페이지를 그대로 받으므로 봇 차단을 겪지 않고,
// 태그 관리자가 나중에 넣은 스크립트·전역 변수·XHR 까지 볼 수 있다
export type Snapshot = {
  url: string
  html: string // 렌더링된 DOM (document.documentElement.outerHTML)
  headers: Record<string, string> // 문서 응답 헤더 (같은 출처로 다시 요청해서 읽은 값)
  cookies: Record<string, string> // document.cookie (HttpOnly 쿠키는 빠진다). cookieValueNames() 밖의 쿠키는 값이 빈 문자열이다
  scriptSrc: string[] // DOM 과 Resource Timing 에서 모은 스크립트 URL
  xhr: string[] // XHR / fetch 요청 호스트 이름
  js: Record<string, string> // jsGlobals() 경로 중 페이지에 있던 것의 값
}

// 브라우저가 보낸 값이라 길이를 믿을 수 없다. 정규식 매칭 시간이 튀지 않도록 자르고, 쓸 수 없는 항목은 버린다
const MAX_URL = 2048
const clipRecord = (record: Record<string, string>, max: number) =>
  Object.entries(record).map(
    ([k, v]) => [k.slice(0, 256), v.slice(0, max)] as [string, string]
  )
const isHttpUrl = (s: string) =>
  s.length <= MAX_URL && /^https?:\/\//i.test(s) && URL.canParse(s)

export async function analyzeSnapshot(snap: Snapshot): Promise<Detected[]> {
  const lower = (record: Record<string, string>, max: number) =>
    new Map<string, string[]>(
      clipRecord(record, max).map(([k, v]) => [k.toLowerCase(), [v]])
    )
  const [page, dns] = await Promise.all([
    buildPage({
      url: snap.url,
      html: snap.html,
      headers: lower(snap.headers, 8192),
      cookies: lower(snap.cookies, 4096),
      dns: new Map(),
      $: cheerio.load(snap.html),
      extraScriptSrc: snap.scriptSrc.filter(isHttpUrl),
      js: new Map(clipRecord(snap.js, 1000).map(([k, v]) => [k, [v]])),
      xhr: [...new Set(snap.xhr.filter((h) => h.length <= 253))],
    }),
    lookupDns(new URL(snap.url).hostname),
  ])
  return detect({ ...page, dns, setCookies: [], appIcons: {} })
}

function detect(page: Page): Detected[] {
  const { list, byName } = technologies()

  const direct = new Map<string, Found>()
  for (const t of list) {
    const hits = analyze(t, page)
    if (hits.length === 0) continue
    hits.sort(
      (a, b) => b.confidence - a.confidence || Number(!!a.dns) - Number(!!b.dns)
    )
    direct.set(t.name, {
      confidence: Math.min(
        100,
        hits.reduce((s, h) => s + h.confidence, 0)
      ),
      versions: hits.map((h) => h.version),
      evidence: hits.map((h) => h.evidence),
      dnsOnly: hits.every((h) => h.dns),
    })
  }

  // implies 를 따라가며 함께 쓰이는 기술을 추가한다
  const withImplies = (names: Iterable<string>) => {
    const out = new Map<string, Found>()
    for (const n of names) {
      const f = direct.get(n)!
      out.set(n, { ...f, versions: [...f.versions], evidence: [...f.evidence] })
    }
    const queue = [...out.keys()]
    while (queue.length) {
      const parentName = queue.shift()!
      const parent = out.get(parentName)!
      for (const imp of byName.get(parentName)?.implies ?? []) {
        if (!byName.has(imp.name)) continue
        const confidence = Math.min(parent.confidence, imp.confidence)
        const existing = out.get(imp.name)
        if (existing) {
          if (imp.version) existing.versions.push(imp.version)
          existing.evidence.push(`implied by ${parentName}`)
          let changed = false
          if (existing.dnsOnly && !parent.dnsOnly) {
            existing.dnsOnly = false
            changed = true
          }
          if (existing.confidence < confidence) {
            existing.confidence = confidence
            changed = true
          }
          if (changed) queue.push(imp.name)
        } else {
          out.set(imp.name, {
            confidence,
            versions: [imp.version],
            evidence: [`implied by ${parentName}`],
            dnsOnly: parent.dnsOnly,
          })
          queue.push(imp.name)
        }
      }
    }
    return out
  }

  // requires / requiresCategory 를 만족하지 못하는 기술은 빼고, 남은 것으로 다시 implies 를 계산 (변화가 없을 때까지)
  let active = [...direct.keys()]
  let result = withImplies(active)
  for (;;) {
    const cats = new Set([...result.keys()].flatMap((n) => byName.get(n)!.cats))
    const next = active.filter((n) => {
      const t = byName.get(n)!
      return (
        t.requires.every((r) => result.has(r)) &&
        t.requiresCategory.every((c) => cats.has(c))
      )
    })
    if (next.length === active.length) break
    active = next
    result = withImplies(active)
  }

  const excluded = new Set(
    [...result.keys()].flatMap((n) => byName.get(n)!.excludes)
  )
  const catName = (id: number) => RAW.categories[id]?.name ?? String(id)
  // 카테고리 우선순위(숫자가 작을수록 중요)가 높은 것부터
  const priority = (name: string) =>
    Math.min(
      99,
      ...byName.get(name)!.cats.map((c) => RAW.categories[c]?.priority ?? 99)
    )

  return [...result.entries()]
    .filter(([name]) => !excluded.has(name))
    .sort(([a], [b]) => priority(a) - priority(b) || a.localeCompare(b))
    .map(([name, f]) => {
      const t = byName.get(name)!
      return {
        name,
        categories: t.cats.map(catName),
        version: pickVersion(f.versions),
        confidence: f.confidence,
        evidence: f.evidence[0],
        website: t.website,
        icon: t.icon,
        dnsOnly: f.dnsOnly,
      }
    })
}
