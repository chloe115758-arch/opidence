"use client";

import { useEffect, useState, useTransition } from "react";
import { analyze } from "@/app/projects/[id]/insights/actions";
import { networkFailure } from "@/lib/network-failure";
import { Banner, Button } from "./ui";

// 이 초를 넘으면 "조금 더 걸리고 있어요"로 바꾼다.
const SLOW_AFTER = 30;

// 분석 버튼, 오늘 남은 횟수, 진행 문구, 실패 안내. 인사이트가 있으면 머리줄 오른쪽([다시 분석하기]), 없으면 빈 상태 카드 안([분석하기])에 놓인다.
// 리서치 질문 입력칸은 가설 판정(5단계)에서 가설로 다시 만든다. 그때까지 화면에서 뺐다(서버 액션은 질문 없이 부른다).
// 호출이 한 번이라 중간 진행률은 알 수 없다. 고정 문구와 지난 시간만 보여 준다.
export function Analyze({ project, remaining, hasInsights }: { project: string; remaining: number; hasInsights: boolean }) {
  const [failed, setFailed] = useState<{ message: string; retry: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!pending) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  // 실제 분석 요청. "다시 시도"는 확인 창 없이 같은 요청을 다시 보낸다(이미 확인을 받았다).
  const execute = () => {
    setFailed(null);
    setSeconds(0);
    start(async () => {
      try {
        const result = await analyze(project);
        if (!result.ok) setFailed({ message: result.message, retry: result.retry });
      } catch {
        const f = networkFailure("analysis");
        setFailed({ message: f.message, retry: f.retry });
      }
    });
  };

  const run = () => {
    if (hasInsights && !window.confirm("다시 분석하면 지금 묶음과 근거를 지우고 새로 만들어요. 분석할 때마다 묶음이 조금 달라질 수 있어요. 오늘 남은 횟수도 1회 줄어요. 계속할까요?")) return;
    execute();
  };

  return (
    <div className={`flex min-w-0 flex-col gap-2 ${hasInsights ? "items-end" : "items-center"}`}>
      {/* 프로토타입과 같은 순서: 머리줄에서는 글자가 버튼 왼쪽, 빈 상태 카드에서는 글자가 버튼 위 */}
      <div className={`acts items-center ${hasInsights ? "" : "flex-col"}`} style={hasInsights ? undefined : { gap: 16 }}>
        <span className="small muted">
          {!hasInsights && "보통 15~30초 걸려요 · "}오늘 남은 분석 {remaining}회
        </span>
        <Button variant={hasInsights ? "sec" : "primary"} loading={pending} disabled={remaining === 0} onClick={run}>
          {pending ? "분석하는 중" : hasInsights ? "다시 분석하기" : "분석하기"}
        </Button>
      </div>
      <div aria-live="polite" className="max-w-xl text-left empty:hidden">
        {pending && (
          // 실측(analysis_runs.duration_ms, 성공 3건): 15.6초~25.6초, 평균 19.7초. 스크린 리더가 매초 읽지 않도록 초 표시는 aria-hidden으로 둔다.
          <Banner info>
            <span className="s13">
              {seconds > SLOW_AFTER ? "조금 더 걸리고 있어요. 창을 닫지 말고 기다려 주세요." : "발언을 읽고 주제를 묶고 있어요. 보통 15~30초 걸려요."} <span aria-hidden="true">· {seconds}초</span>
            </span>
          </Banner>
        )}
        {failed && !pending && (
          <div className="flex flex-col items-start gap-2">
            <Banner alert>
              <span className="s13">{failed.message}</span>
            </Banner>
            {/* 다시 해서 풀릴 수 있는 실패에만 버튼을 둔다(lib/failure.ts) */}
            {failed.retry && (
              <Button small onClick={execute}>
                다시 시도
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
