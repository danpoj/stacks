// 분석할 탭 안에서 실행되는 함수들.
// browser.scripting.executeScript 가 함수 소스를 문자열로 옮겨 실행하므로
// 바깥 변수나 import 를 쓰면 안 되고, 함수 하나 안에서 모든 걸 끝내야 한다.

export type PageData = {
  url: string
  html: string
  headers: Record<string, string>
  cookies: Record<string, string>
  scriptSrc: string[]
  xhr: string[]
}

// 확장의 격리된 환경(ISOLATED world)에서 실행: DOM, 쿠키, 네트워크 기록, 문서 응답 헤더를 모은다.
// valueCookies: 규칙이 값까지 보는 쿠키 이름(소문자, /api/stack/globals). 나머지 쿠키는 이름만 보낸다
export async function collectPage(
  maxHtml: number,
  valueCookies: string[]
): Promise<PageData> {
  // 서버는 2048자가 넘는 URL 을 버리므로 보내지 않는다 (광고 스크립트에 아주 긴 쿼리가 붙는 경우가 있다)
  const http = (u: string) => u.length <= 2048 && /^https?:\/\//i.test(u)

  // 처음 HTML 이 아니라 지금 렌더링된 DOM 을 보낸다 (나중에 추가된 태그까지 포함)
  const html = document.documentElement.outerHTML.slice(0, maxHtml)

  // 세션 쿠키 같은 값이 서버로 가지 않도록, 대부분의 쿠키는 값을 비우고 이름만 보낸다
  const keepValue = new Set(valueCookies)
  const cookies: Record<string, string> = {}
  for (const pair of document.cookie.split(";")) {
    const i = pair.indexOf("=")
    if (i <= 0) continue
    const name = pair.slice(0, i).trim()
    cookies[name] = keepValue.has(name.toLowerCase())
      ? pair.slice(i + 1).trim()
      : ""
  }

  // Resource Timing: 페이지가 지금까지 불러온 리소스. 태그 관리자가 나중에 넣은 스크립트와 XHR 도 여기 남는다
  const resources = performance.getEntriesByType(
    "resource"
  ) as PerformanceResourceTiming[]
  const scriptSrc = new Set<string>()
  document
    .querySelectorAll<HTMLScriptElement>("script[src]")
    .forEach((s) => http(s.src) && scriptSrc.add(s.src))
  const xhr = new Set<string>()
  for (const r of resources) {
    if (!http(r.name)) continue
    if (r.initiatorType === "script") scriptSrc.add(r.name)
    else if (["xmlhttprequest", "fetch", "beacon"].includes(r.initiatorType))
      xhr.add(new URL(r.name).hostname)
  }

  // 응답 헤더는 페이지에서 읽을 수 없으므로 같은 주소를 한 번 더 요청해서 헤더만 보고 본문은 버린다.
  // 같은 출처 요청이고 사용자의 쿠키가 함께 가므로 봇 차단에 막히지 않는다
  const headers: Record<string, string> = {}
  try {
    const res = await fetch(location.href, {
      credentials: "include",
      signal: AbortSignal.timeout(5000),
    })
    res.headers.forEach((v, k) => (headers[k] = v))
    await res.body?.cancel()
  } catch {
    // 헤더 없이도 나머지 신호로 분석할 수 있다
  }

  return {
    url: location.href,
    html,
    headers,
    cookies,
    scriptSrc: [...scriptSrc],
    xhr: [...xhr],
  }
}

// 페이지의 실제 JS 환경(MAIN world)에서 실행: 전역 변수 경로마다 값이 있는지 읽는다.
// 예: "pbjs.version" → window.pbjs.version
export function readGlobals(paths: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const path of paths) {
    try {
      let value: unknown = window
      for (const key of path.split(".")) {
        if (value === null || value === undefined) break
        value = (value as Record<string, unknown>)[key]
      }
      if (value === null || value === undefined) continue
      // 문자열·숫자는 버전 추출에 쓰도록 그대로, 객체·함수는 "있다"는 것만 알린다
      out[path] =
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean"
          ? String(value).slice(0, 1000)
          : "true"
    } catch {
      // 접근하면 예외를 던지는 getter 등은 건너뛴다
    }
  }
  return out
}
