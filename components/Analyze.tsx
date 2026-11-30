"use client";

import { Button, SectionMessage, TextButton, TextField } from "@montage-ui/core";
import { useEffect, useState, useTransition } from "react";
import { analyze } from "@/app/(project)/insights/actions";
import { networkFailure } from "@/lib/network-failure";

// 이 초를 넘으면 "조금 더 걸리고 있어요"로 바꾼다.
const SLOW_AFTER = 30;
const MAX_QUESTIONS = 3; // lib/cluster.ts의 MAX_QUESTIONS와 같다(서버가 다시 검사한다). 서버 전용 모듈이 아니어도 번들을 작게 하려고 따로 둔다.
const MAX_QUESTION = 200; // lib/cluster.ts의 MAX_QUESTION과 같다

// 이끄는 질문이 아니라 열린 질문으로 쓴다.
const PLACEHOLDERS = ["예: 반납할 때 어떤 경험을 했나요?", "예: 앱을 쓰면서 어떤 일이 있었나요?", "예: 이용하면서 기억에 남는 순간은 언제였나요?"];

// 리서치 질문 입력(선택), 분석 버튼, 오늘 남은 횟수, 진행 문구, 실패 안내.
// 질문을 비워 두면 지금처럼 알아서 묶고, 적으면 질문마다 답과 반대되는 말을 정리한다. initialQuestions는 지난 분석의 질문이다(다시 분석할 때 미리 채운다).
// 호출이 한 번이라 중간 진행률은 알 수 없다. 고정 문구와 지난 시간만 보여 준다.
export function Analyze({ remaining, disabled, hasInsights, initialQuestions }: { remaining: number; disabled: boolean; hasInsights: boolean; initialQuestions: string[] }) {
  const [questions, setQuestions] = useState<string[]>(initialQuestions.length > 0 ? initialQuestions : [""]);
  const [failed, setFailed] = useState<{ message: string; retry: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [pending, start] = useTransition();
  const filled = questions.map((q) => q.trim()).filter(Boolean);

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
        const result = await analyze(filled);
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

  const waiting =
    seconds > SLOW_AFTER
      ? "조금 더 걸리고 있어요. 창을 닫지 말고 기다려 주세요."
      : filled.length > 0
        ? "질문과 발언을 읽고 있어요. 질문이 있으면 조금 더 걸려요." // 질문 기반은 아직 실측값이 없어 숫자를 쓰지 않는다
        : "발언을 읽고 주제를 묶고 있어요. 보통 15~30초 걸려요.";

  return (
    <div className="w-full space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-fg">무엇을 알고 싶나요? (선택)</legend>
        <p className="text-sm text-fg-2">질문을 적으면 질문마다 답과 반대되는 말을 찾아 정리해요. 비워 두면 알아서 묶어요.</p>
        <div className="space-y-2">
          {questions.map((q, i) => (
            <div key={i}>
              <label htmlFor={`question-${i}`} className="sr-only">
                질문 {i + 1}
              </label>
              <TextField
                id={`question-${i}`}
                value={q}
                disabled={pending}
                maxLength={MAX_QUESTION}
                placeholder={PLACEHOLDERS[i]}
                onChange={(e) => setQuestions((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {questions.length < MAX_QUESTIONS ? (
            <TextButton className="tap" size="small" disabled={pending} onClick={() => setQuestions((list) => [...list, ""])}>
              + 질문 추가
            </TextButton>
          ) : (
            <p className="text-xs text-fg-3">질문은 {MAX_QUESTIONS}개까지 쓸 수 있어요.</p>
          )}
          <p className="text-xs text-fg-3">질문은 분석 결과와 함께 저장돼요.</p>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button className="tap" size="medium" loading={pending} disabled={disabled || remaining === 0} onClick={run}>
          {hasInsights ? "다시 분석하기" : "분석하기"}
        </Button>
        <p className="text-sm text-fg-2">
          오늘 남은 분석 <span className="font-semibold text-fg">{remaining}회</span>
          <span className="text-fg-3"> · 하루 10회예요. 자정에 다시 채워져요</span>
        </p>
      </div>
      <div aria-live="polite">
        {pending && (
          // 실측(analysis_runs.duration_ms, 성공 3건): 15.6초~25.6초, 평균 19.7초(질문 없는 분석). 출력이 길면 더 걸린다(25.6초는 출력 2,556토큰).
          // 스크린 리더가 매초 읽지 않도록 초 표시는 aria-hidden으로 두고, 안내 문장만 읽게 한다.
          <SectionMessage variant="info">
            {waiting} <span aria-hidden="true">· 분석하는 중… {seconds}초</span>
          </SectionMessage>
        )}
        {failed && !pending && (
          <div className="space-y-3">
            <SectionMessage variant="negative">{failed.message}</SectionMessage>
            {/* 다시 해서 풀릴 수 있는 실패에만 버튼을 둔다(lib/failure.ts) */}
            {failed.retry && (
              <Button size="small" onClick={execute}>
                다시 시도
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
