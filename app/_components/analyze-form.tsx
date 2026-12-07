"use client"

import { IconSearch } from "@tabler/icons-react"
import Form from "next/form"
import { useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

import { BrandMark } from "./brand-mark"
import { CHROME_STORE_URL } from "./extension-promo"

// next/form 은 클라이언트 내비게이션(transition)으로 /?url= 로 이동해 ViewTransition 이 동작한다
export function AnalyzeForm() {
  const [value, setValue] = useState("")

  return (
    <Form action="/">
      <InputGroup className="h-12 bg-muted/50">
        <InputGroupAddon>
          <IconSearch />
        </InputGroupAddon>
        <InputGroupInput
          name="url"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="example.com"
          aria-label="Website URL to analyze"
          autoComplete="url"
          className="font-mono"
          required
        />
        <InputGroupAddon align="inline-end">
          {/* useSearchParams 는 요청 시점 데이터라 버튼만 Suspense 로 감싸고, 정적 셸에는 활성 버튼을 보여준다 */}
          <Suspense fallback={<AnalyzeButton />}>
            <AnalyzeButtonForCurrentUrl value={value} />
          </Suspense>
        </InputGroupAddon>
      </InputGroup>
      {/* 서버에서 받아 온 HTML 만 보므로, 실제 브라우저에서 도는 확장보다 놓치는 게 많다 */}
      <p className="mt-2 text-xs text-muted-foreground">
        The web version only sees what the server returns, so results may be
        incomplete. For the most accurate results, use the{" "}
        <a
          href={CHROME_STORE_URL}
          target="_blank"
          rel="noreferrer"
          className="text-foreground"
        >
          Chrome extension
        </a>
        .
      </p>
    </Form>
  )
}

// 입력값이 지금 분석 중인 ?url= 과 같으면 다시 제출할 이유가 없으니 막는다
function AnalyzeButtonForCurrentUrl({ value }: { value: string }) {
  const current = useSearchParams().get("url")
  return <AnalyzeButton disabled={value === current} />
}

function AnalyzeButton({ disabled }: { disabled?: boolean }) {
  return (
    <InputGroupButton
      type="submit"
      variant="default"
      size="sm"
      disabled={disabled}
    >
      Analyze
      <BrandMark data-icon="inline-end" />
    </InputGroupButton>
  )
}
