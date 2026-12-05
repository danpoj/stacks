import { browser } from "wxt/browser"

import { collectPage, readGlobals } from "./collect"

// 개발 중(wxt dev)에는 로컬 Next 서버, 배포 빌드에서는 실제 사이트를 쓴다. WXT_API_URL 로 바꿀 수 있다
export const API_URL: string =
  import.meta.env.WXT_API_URL ||
  (import.meta.env.DEV
    ? "http://localhost:3000"
    : "https://stacks.danpoj.site")

// 서버 응답 형식 (lib/api.ts 의 Technology 스키마)
export type Technology = {
  name: string
  categories: string[]
  version?: string
  confidence: number
  evidence: string
  website?: string
  icon?: string
  dnsOnly: boolean
}

// Vercel 요청 본문 한도(4.5MB) 안에 들어오도록 HTML 은 앞부분만 보낸다
const MAX_HTML = 2_000_000

export class UnsupportedPageError extends Error {}

export const iconUrl = (icon = "default.svg") =>
  `${API_URL}/icons/${encodeURIComponent(icon)}`

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}))
  if (!res.ok)
    throw new Error(
      (body as { error?: string }).error ?? `Server returned ${res.status}`
    )
  return body as T
}

export async function analyzeTab(
  tabId: number,
  onStep?: (step: "reading" | "matching") => void
) {
  onStep?.("reading")
  // 읽을 전역 변수와 값을 보낼 쿠키 목록. 서버가 하루 동안 캐시하라고 알려 주므로 브라우저 HTTP 캐시가 재사용한다
  const globals = await fetch(`${API_URL}/api/stack/globals`).then((r) =>
    json<{ globals: string[]; cookies?: string[] }>(r)
  )
  const [page] = await browser.scripting
    .executeScript({
      target: { tabId },
      func: collectPage,
      args: [MAX_HTML, globals.cookies ?? []],
    })
    .catch(() => {
      throw new UnsupportedPageError()
    })
  const [js] = await browser.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: readGlobals,
    args: [globals.globals],
  })
  if (!page?.result) throw new UnsupportedPageError()

  onStep?.("matching")
  const res = await fetch(`${API_URL}/api/stack`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...page.result, js: js?.result ?? {} }),
  })
  return json<{ url: string; technologies: Technology[] }>(res)
}
