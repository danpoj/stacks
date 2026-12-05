import { ImageResponse } from "next/og"

import { BANNER } from "@/lib/banner"

export const alt = "Stacks — The web technology profiler"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// globals.css 의 다크 테마 토큰 (oklch 0.145 / 0.985 / 0.708)
const BACKGROUND = "#0a0a0a"
const FOREGROUND = "#fafafa"
const MUTED = "#a1a1a1"

const TAGLINE = "The web technology profiler"
const PADDING = 72

// 배너 한 칸 크기. 홈 배너의 Menlo(폭 0.6em, line-height 1.1) 비율을 따른다
const CELL_W = 20
const CELL_H = 37
const STROKE = 2.25
const GAP = 3.75 // 이중선 두 줄 사이 거리의 절반

// 박스 그리기 문자를 폰트 대신 도형으로 그린다 (Satori 기본 폰트엔 해당 글리프가 없다)
function cellPath(char: string, x: number, y: number): string | null {
  const l = x
  const r = x + CELL_W
  const t = y
  const b = y + CELL_H
  const cx = x + CELL_W / 2
  const cy = y + CELL_H / 2
  const g = GAP

  switch (char) {
    case "═":
      return `M${l} ${cy - g}H${r}M${l} ${cy + g}H${r}`
    case "║":
      return `M${cx - g} ${t}V${b}M${cx + g} ${t}V${b}`
    case "╔":
      return `M${r} ${cy - g}H${cx - g}V${b}M${r} ${cy + g}H${cx + g}V${b}`
    case "╗":
      return `M${l} ${cy - g}H${cx + g}V${b}M${l} ${cy + g}H${cx - g}V${b}`
    case "╚":
      return `M${cx - g} ${t}V${cy + g}H${r}M${cx + g} ${t}V${cy - g}H${r}`
    case "╝":
      return `M${cx + g} ${t}V${cy + g}H${l}M${cx - g} ${t}V${cy - g}H${l}`
    default:
      return null
  }
}

function Banner() {
  const columns = Math.max(...BANNER.map((line) => [...line].length))
  const blocks: React.ReactNode[] = []
  const shadow: string[] = []

  BANNER.forEach((line, row) => {
    ;[...line].forEach((char, col) => {
      const x = col * CELL_W
      const y = row * CELL_H
      if (char === "█") {
        blocks.push(
          <rect
            key={`${row}-${col}`}
            x={x}
            y={y}
            width={CELL_W}
            height={CELL_H}
            fill={FOREGROUND}
          />
        )
        return
      }
      const d = cellPath(char, x, y)
      if (d) shadow.push(d)
    })
  })

  const width = columns * CELL_W
  const height = BANNER.length * CELL_H

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path
        d={shadow.join("")}
        fill="none"
        stroke={MUTED}
        strokeWidth={STROKE}
        strokeLinecap="square"
      />
      {blocks}
    </svg>
  )
}

// 태그라인만 Geist Mono 로 그린다. 받아오지 못하면 기본 폰트로 그린다
async function loadGeistMono(text: string) {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400&text=${encodeURIComponent(text)}`
    ).then((res) => res.text())
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1]
    if (!url) return null
    return await fetch(url).then((res) => res.arrayBuffer())
  } catch {
    return null
  }
}

export default async function Image() {
  const tagline = TAGLINE.toUpperCase()
  const geistMono = await loadGeistMono(tagline)

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: PADDING,
          background: BACKGROUND,
          color: FOREGROUND,
        }}
      >
        <Banner />
        <div
          style={{
            display: "flex",
            alignSelf: "flex-end",
            fontFamily: geistMono ? "Geist Mono" : undefined,
            fontSize: 30,
            letterSpacing: "0.05em",
          }}
        >
          {tagline}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: geistMono
        ? [{ name: "Geist Mono", data: geistMono, style: "normal", weight: 400 }]
        : undefined,
    }
  )
}
