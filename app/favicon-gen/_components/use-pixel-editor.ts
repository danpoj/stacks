"use client"

import { useEffect, useReducer } from "react"

import {
  blank,
  floodFill,
  GRID_SIZES,
  resample,
  type GridSize,
  type Pixel,
  type Pixels,
} from "@/lib/favicon/pixels"

export type Drawing = { size: GridSize; pixels: Pixels }

type State = Drawing & {
  // 되돌리기/다시하기용 스냅샷. 32×32 라도 1,024칸이라 통째로 복사해 쌓아도 가볍다
  past: Drawing[]
  future: Drawing[]
}

type Action =
  // 한 번의 드래그는 되돌리기 한 번으로 묶이도록, 시작할 때만 스냅샷을 남긴다
  | { type: "strokeStart" }
  | { type: "paint"; indices: number[]; color: Pixel }
  | { type: "fill"; index: number; color: Pixel }
  | { type: "resize"; size: GridSize }
  | { type: "clear" }
  | { type: "undo" }
  | { type: "redo" }

const HISTORY_LIMIT = 100

const snapshot = ({ size, pixels }: State): Drawing => ({ size, pixels })

function withHistory(state: State, next: Drawing): State {
  return {
    ...next,
    past: [...state.past, snapshot(state)].slice(-HISTORY_LIMIT),
    future: [],
  }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "strokeStart":
      return {
        ...state,
        past: [...state.past, snapshot(state)].slice(-HISTORY_LIMIT),
        future: [],
      }
    case "paint": {
      if (action.indices.every((i) => state.pixels[i] === action.color)) {
        return state
      }
      const pixels = [...state.pixels]
      for (const i of action.indices) pixels[i] = action.color
      return { ...state, pixels }
    }
    case "fill": {
      const pixels = floodFill(
        state.pixels,
        state.size,
        action.index,
        action.color
      )
      return pixels === state.pixels
        ? state
        : withHistory(state, { size: state.size, pixels })
    }
    case "resize":
      return action.size === state.size
        ? state
        : withHistory(state, {
            size: action.size,
            pixels: resample(state.pixels, state.size, action.size),
          })
    case "clear":
      return withHistory(state, {
        size: state.size,
        pixels: blank(state.size),
      })
    case "undo": {
      const previous = state.past.at(-1)
      if (!previous) return state
      return {
        ...previous,
        past: state.past.slice(0, -1),
        future: [snapshot(state), ...state.future],
      }
    }
    case "redo": {
      const [next, ...rest] = state.future
      if (!next) return state
      return {
        ...next,
        past: [...state.past, snapshot(state)],
        future: rest,
      }
    }
  }
}

const STORAGE_KEY = "stacks:pixel-favicon"
// 이름을 Dappalyzer 에서 Stacks 로 바꾸기 전의 키. 예전에 그리던 그림을 잃지 않도록 새 키가 없을 때만 읽는다
const LEGACY_STORAGE_KEY = "dappalyzer:pixel-favicon"
const DEFAULT_SIZE: GridSize = 16

// 새로고침해도 그리던 그림이 남도록 localStorage 에서 불러온다.
// 에디터는 사용자가 Draw 탭을 눌러야 그려지므로 서버 렌더 결과와 어긋나지 않는다
function init(): State {
  const empty = { size: DEFAULT_SIZE, pixels: blank(DEFAULT_SIZE) }
  let saved: Drawing = empty
  if (typeof window !== "undefined") {
    try {
      const parsed = JSON.parse(
        localStorage.getItem(STORAGE_KEY) ??
          localStorage.getItem(LEGACY_STORAGE_KEY) ??
          "null"
      )
      if (
        GRID_SIZES.includes(parsed?.size) &&
        Array.isArray(parsed.pixels) &&
        parsed.pixels.length === parsed.size * parsed.size
      ) {
        saved = parsed
      }
    } catch {
      // 깨진 저장값이나 막힌 저장소는 무시하고 빈 그림으로 시작한다
    }
  }
  return { ...saved, past: [], future: [] }
}

export function usePixelEditor() {
  const [state, dispatch] = useReducer(reducer, undefined, init)
  const { size, pixels } = state

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ size, pixels }))
    } catch {
      // 저장이 막힌 환경(시크릿 모드 등)에서는 무시한다
    }
  }, [size, pixels])

  return {
    size,
    pixels,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    dispatch,
  }
}

export type PixelEditorState = ReturnType<typeof usePixelEditor>
