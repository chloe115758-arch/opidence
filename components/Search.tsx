"use client";

import { useEffect, useState, useTransition } from "react";
import { ask, type AskResult } from "@/app/projects/[id]/ask/actions";
import { CiteLink } from "@/components/CiteLink";
import { EXAMPLES } from "@/components/examples";
import { EmptyCard } from "@/components/Page";
import { Quote } from "@/components/Quote";
import type { Checked } from "@/lib/evidence";
import { networkFailure } from "@/lib/network-failure";
import { Banner, Button } from "./ui";

const MAX_QUESTION = 200; // lib/answer.ts의 MAX_QUESTION과 같다(서버가 다시 검사한다). 서버 전용 모듈이 아니어도 클라이언트 번들에 넣지 않으려고 따로 둔다.
const SLOW_AFTER = 30; // 이 초를 넘으면 "조금 더 걸리고 있어요"로 바꾼다.

// 입력, 남은 횟수, 진행 문구, 결과(위: 요약 문장, 아래: 찾은 발언).
// view="a"이면 요약 문장 옆 번호를 숨긴다(사용성 테스트 비교용). 기본(B)은 문장 옆 번호가 아래 원문 카드를 가리킨다.
export function Search({ project, remaining, disabled, pendingIndex, view }: { project: string; remaining: number; disabled: boolean; pendingIndex: number; view: "a" | "b" }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [lastAsked, setLastAsked] = useState(""); // "다시 시도"가 그대로 다시 실행할 마지막 질문(입력 칸을 고쳐도 바뀌지 않는다)
  const [seconds, setSeconds] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!pending) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const execute = (q: string) => {
    setLastAsked(q);
    setResult(null);
    setSeconds(0);
    start(async () => {
      try {
        setResult(await ask(project, q));
      } catch {
        // 서버에 닿지 못한 경우(연결 끊김). 입력한 질문은 그대로 남아 있다.
        const f = networkFailure("search");
        setResult({ ok: false, message: f.message, retry: f.retry });
      }
    });
  };

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    execute(question);
  };

  // 예시 칩은 입력 칸을 채우기만 한다(프로토타입은 바로 찾지만, 여기서는 하루 횟수가 줄기 때문에 [찾기]를 눌러야 찾는다).
  const examples = (
    <div className="flow" style={{ justifyContent: "inherit" }}>
      {EXAMPLES.map((x) => (
        <button key={x} type="button" className="chip" onClick={() => setQuestion(x)}>
          {x}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <form onSubmit={run} className="row flex-wrap">
        <input
          id="q"
          name="q"
          aria-label="찾고 싶은 내용"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          required
          maxLength={MAX_QUESTION}
          placeholder="예: 이용하면서 불편했던 점은 무엇인가요?"
          className="min-w-0 flex-1 basis-56 rounded-lg border border-line bg-surface focus:border-accent focus:shadow-[0_0_0_1px_var(--acc)] focus:outline-none"
          style={{ padding: "12px 16px" }}
        />
        <Button type="submit" loading={pending} disabled={disabled || remaining === 0}>
          찾기
        </Button>
      </form>

      {!result && !pending && examples}
      <span className="small muted">오늘 남은 검색 {remaining}회 · 하루 30회예요. 자정에 다시 채워져요</span>

      <div aria-live="polite" className="empty:hidden">
        {pending && (
          // 걸린 시간은 추정해서 적지 않는다. 지난 시간만 보여 준다(스크린 리더가 매초 읽지 않도록 aria-hidden).
          <Banner info>
            <span className="s13">
              {pendingIndex > 0
                ? `처음 한 번만 준비하는 중이에요. 참가자 발언 ${pendingIndex}개를 검색용으로 읽어 두느라 평소보다 오래 걸려요. 다음부터는 바로 찾아요.`
                : "비슷한 발언을 찾고 요약하는 중이에요."}{" "}
              {seconds > SLOW_AFTER && "조금 더 걸리고 있어요. 창을 닫지 말고 기다려 주세요. "}
              <span aria-hidden="true">· 찾는 중… {seconds}초</span>
            </span>
          </Banner>
        )}
        {result && !result.ok && !pending && (
          <div className="flex flex-col items-start gap-2">
            <Banner alert>
              <span className="s13">{result.message}</span>
            </Banner>
            {/* 다시 해서 풀릴 수 있는 실패에만 버튼을 둔다. 키·모델·크레딧·한도처럼 눌러도 똑같이 실패하는 경우에는 두지 않는다. */}
            {result.retry && (
              <Button small onClick={() => execute(lastAsked)}>
                다시 시도
              </Button>
            )}
          </div>
        )}
      </div>

      {result?.ok && !pending && <Result project={project} result={result} view={view} examples={examples} />}
    </>
  );
}

function Result({ project, result, view, examples }: { project: string; result: Extract<AskResult, { ok: true }>; view: "a" | "b"; examples: React.ReactNode }) {
  // 근거가 하나도 인정되지 않은 문장은 기본으로 숨긴다. 근거 번호는 보이는 문장에 나온 순서대로 1부터.
  const shown = result.sentences.filter((s) => s.grounded);
  const hidden = result.sentences.filter((s) => !s.grounded);
  const cards = new Map<string, Checked>();
  for (const e of shown.flatMap((s) => s.evidence)) if (e.status === "verified" && !cards.has(e.id)) cards.set(e.id, e);
  const cited = [...cards.keys()];
  const others = result.found.filter((u) => !cards.has(u.id)); // 질문과 가깝게 찾았지만 요약이 쓰지 않은 발언
  const numbered = view === "b";

  return (
    <>
      {result.indexed > 0 && <span className="small muted">처음 한 번만 하는 준비를 마쳤어요(발언 {result.indexed}개).</span>}

      {shown.length === 0 ? (
        <EmptyCard
          ill="search"
          title="원문에서 찾지 못했어요"
          desc="전사본에 없는 내용은 지어내지 않아요. 다른 말로 찾아보거나 원문을 직접 확인해 주세요."
          extra={
            <>
              <b className="s13 muted">이렇게 찾아보세요</b>
              <div style={{ justifyContent: "center", display: "contents" }}>{examples}</div>
            </>
          }
        />
      ) : (
        // display: contents: 두 카드를 본문의 간격(24px) 그대로 놓으면서, 아래 강조 규칙이 두 카드를 함께 가리킬 수 있게 묶는다
        <section className="contents">
          {/* 선택된 인용 카드(#cite-n:target)를 가리키는 번호와 그 문장을 함께 강조한다. 선택 상태에만 적용된다. */}
          {numbered && (
            <style>
              {cited.map((_, i) => `section:has(#cite-${i + 1}:target) a[href="#cite-${i + 1}"]`).join(",") +
                "{outline:2px solid var(--acc);outline-offset:2px;border-radius:4px}" +
                cited.map((_, i) => `section:has(#cite-${i + 1}:target) p:has(> a[href="#cite-${i + 1}"])`).join(",") +
                "{background:var(--acc-bg);box-shadow:0 0 0 6px var(--acc-bg);border-radius:4px}"}
            </style>
          )}
          <div className="card">
            <div className="card-h">
              <h2>요약</h2>
            </div>
            {shown.map((s) => {
              const dropped = s.evidence.filter((e) => e.status !== "verified");
              const moderator = dropped.filter((e) => e.status === "moderator").length;
              return (
                <div key={s.text}>
                  <p className="m-0">
                    {s.text}
                    {numbered && s.evidence.flatMap((e) => (e.status === "verified" ? [<CiteLink key={e.id} n={cited.indexOf(e.id) + 1} />] : []))}
                  </p>
                  {dropped.length > 0 && (
                    // 걸러 낸 근거는 정상 상태다. 오류 색을 쓰지 않고 중립 색으로 알린다.
                    <p className="small muted m-0 mt-1">
                      인정하지 않은 근거 {dropped.length}개 (진행자 발언 {moderator}개 · 원문에 없는 번호 {dropped.length - moderator}개)
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="card">
            <div className="card-h">
              <h2>찾은 발언 {cited.length}개</h2>
            </div>
            {cited.map((id, i) => (
              <Quote key={id} project={project} checked={cards.get(id)!} n={numbered ? i + 1 : undefined} />
            ))}
          </div>
        </section>
      )}

      {hidden.length > 0 && (
        <details className="card">
          <summary className="link cursor-pointer">근거 없는 문장 {hidden.length}개 보기</summary>
          <ul className="m-0 mt-3.5 flex list-none flex-col gap-3.5 p-0">
            {hidden.map((s) => (
              <li key={s.text} className="rounded-lg border border-dashed border-line bg-fill px-4 py-3.5">
                <span className="pill p-wait">근거 없음</span>
                <p className="m-0 mt-2 text-fg-2">{s.text}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {others.length > 0 && (
        <details className="card">
          <summary className="link cursor-pointer">
            {shown.length === 0 ? "질문과 가까운 발언" : "요약에 쓰지 않은 가까운 발언"} {others.length}개 보기
          </summary>
          <div className="mt-3.5 flex flex-col gap-3.5">
            {others.map((u) => (
              <Quote key={u.id} project={project} checked={{ id: u.id, status: "verified", utterance: u }} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}
