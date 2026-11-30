"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { runStep, runTogether } from "@/app/projects/[id]/actions";
import { networkFailure } from "@/lib/network-failure";
import { KIND_LABEL, estimateSeconds, toStages, type Kind } from "@/lib/results";
import { toast } from "./ui";

// AI 작업([정리 시작], [다시 만들기], [만들기])을 프로젝트 화면의 공통 틀에서 실행한다.
// 틀은 메뉴를 옮겨 다녀도 그대로 남으므로, 정리 중에 다른 메뉴로 가도 작업이 계속된다. 창을 닫거나 새로 고치면 멈추고, 저장된 단계는 남는다.
// 한 번에 작업 하나만 돈다: 도는 동안에는 다시 누를 수 없다.

export type Job = {
  mode: "all" | "one"; // all: [정리 시작]의 여러 단계, one: 결과 하나만
  kinds: Kind[]; // 이번에 만드는 것 전부
  done: Kind[]; // 끝난 것
  current: Kind[]; // 지금 만드는 것(함께 도는 단계는 여러 개)
  startedAt: number;
  estimate: number; // 전체 어림 시간(초)
};
export type Failure = { mode: Job["mode"]; kind: Kind; message: string; retry: boolean; rest: Kind[]; done: Kind[] };
// start의 project는 부르는 화면이 넘긴다(이 틀은 주소를 읽지 않는다: 주소를 읽으면 화면의 고정된 부분을 미리 그려 둘 수 없다).
type Api = { job: Job | null; failure: Failure | null; busy: boolean; start: (project: string, mode: Job["mode"], kinds: Kind[], verb?: string, part?: "concepts") => void; dismiss: () => void };

const Ctx = createContext<Api>({ job: null, failure: null, busy: false, start: () => {}, dismiss: () => {} });
export const useJobs = () => useContext(Ctx);

// 결과가 있는 화면. 끝났을 때 [결과 보기]가 가는 곳이다.
const PAGE: Record<Kind, string> = {
  insights: "/insights", hypotheses: "/insights?tab=hyp", persona_goal: "/personas", features: "/features", conclusion: "/conclusion",
  persona_behavior: "/personas?method=beh", persona_jtbd: "/personas?method=jtbd",
};

export function Jobs({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<Job | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const running = useRef(false);
  const startRef = useRef<Api["start"]>(() => {});

  const start = useCallback<Api["start"]>(
    (id, mode, kinds, verb = "다시 만들기", part) => {
      if (running.current || kinds.length === 0) return; // 정리 중에는 또 시작하지 않는다
      running.current = true;
      setFailure(null);
      const base = `/projects/${id}`;
      const stages = mode === "all" ? toStages(kinds) : kinds.map((k) => [k]);
      const begun = { mode, kinds, startedAt: Date.now(), estimate: estimateSeconds(kinds) };
      (async () => {
        const done: Kind[] = [];
        for (let i = 0; i < stages.length; i++) {
          const stage = stages[i];
          setJob({ ...begun, done: [...done], current: stage });
          let failed: { kind: Kind; message: string; retry: boolean; failed: Kind[] } | null = null;
          try {
            if (stage.length > 1) {
              const r = await runTogether(id, stage);
              if (!r.ok) failed = r;
            } else {
              const r = await runStep(id, stage[0], part);
              if (!r.ok) failed = { ...r, kind: stage[0], failed: stage };
            }
          } catch {
            const f = networkFailure("analysis");
            failed = { kind: stage[0], message: f.message, retry: f.retry, failed: stage };
          }
          if (failed) {
            // 멈춘다. 함께 돌던 단계 중 끝난 것은 저장됐으므로, 다시 시도는 실패한 단계와 그 뒤만 돈다.
            const rest = [...failed.failed, ...stages.slice(i + 1).flat()];
            const info: Failure = { mode, kind: failed.kind, message: failed.message, retry: failed.retry, rest, done: [...done, ...stage.filter((k) => !failed!.failed.includes(k))] };
            running.current = false;
            setJob(null);
            setFailure(info);
            toast(`${KIND_LABEL[failed.kind]}에서 멈췄어요. ${failed.message}`, { alert: true, action: failed.retry ? { label: "다시 시도", onClick: () => startRef.current(id, mode, rest, verb, part) } : undefined });
            return;
          }
          done.push(...stage);
        }
        running.current = false;
        setJob(null);
        // 단계마다 알리지 않고, 다 끝났을 때 한 번만 알린다.
        if (mode === "all") toast("리서치 정리가 완료됐어요!", { action: { label: "결과 보기", href: base } });
        else if (part) toast(`컨셉 3개 ${verb}가 완료됐어요!`, { action: { label: "결과 보기", href: `${base}/features?tab=concepts` } });
        else toast(`${KIND_LABEL[kinds[0]]} ${verb}가 완료됐어요!`, { action: { label: "결과 보기", href: base + PAGE[kinds[0]] } });
      })();
    },
    [],
  );
  useEffect(() => {
    startRef.current = start;
  }, [start]);

  const api = useMemo<Api>(() => ({ job, failure, busy: job !== null, start, dismiss: () => setFailure(null) }), [job, failure, start]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

// "정리 중 · 3/5 페르소나": 사이드바(좁은 화면에서는 위쪽 메뉴)에 보이는 작은 진행 표시.
export function JobChip() {
  const { job, failure } = useJobs();
  const seconds = useElapsed(job?.startedAt);
  if (!job && !failure) return <span role="status" aria-live="polite" className="sr-only" />;
  if (!job)
    return (
      <span role="status" aria-live="polite" className="jobchip failed">
        <span aria-hidden="true">!</span>
        <span className="min-w-0 truncate">{KIND_LABEL[failure!.kind]}에서 멈춤</span>
      </span>
    );
  const label = job.current.map((k) => KIND_LABEL[k]).join(" · ");
  const position = job.done.length + 1;
  return (
    <span role="status" aria-live="polite" className="jobchip" title={`지금까지 ${seconds}초`}>
      <span className="spin" aria-hidden="true" />
      <span className="min-w-0 truncate">
        {job.mode === "all" ? `정리 중 · ${job.current.length > 1 ? `${position}~${position + job.current.length - 1}` : position}/${job.kinds.length} ${label}` : `만드는 중 · ${label}`}
      </span>
    </span>
  );
}

// 시작한 뒤 지난 초. 화면 읽기 도구가 매초 읽지 않게 이 값은 aria-hidden 안에서만 쓴다.
export function useElapsed(startedAt?: number) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt ? seconds : 0;
}
