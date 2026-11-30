"use client";

import { KIND_LABEL, aboutTime, estimateSeconds, toStages, type Kind, type Status } from "@/lib/results";
import { useElapsed, useJobs } from "./Jobs";
import { Banner, Button } from "./ui";

export type Step = { kind: Kind; status: Status; edited: boolean };

// [정리 시작]: 묶기·가설 판정 → 페르소나 → 기능 → 결론을 차례로 실행한다. 실행 자체는 공통 틀(components/Jobs.tsx)이 맡아서, 다른 메뉴로 가도 계속된다.
// 누르자마자 지금 무엇을 하는지, 전체가 얼마나 걸리는지 보여 준다. 단계가 끝날 때마다 저장되어 진행 현황이 채워진다.
// 한 단계가 실패하면 거기서 멈추고 그 단계부터 다시 시도할 수 있다. 낡은 결과를 자동으로 다시 만들지 않는다(D-08).
// changed: 정리한 뒤로 인터뷰가 바뀌었는가. added(새 인터뷰가 올라옴), changed(지웠거나 바뀜), false
export function Pipeline({ project, steps, changed, center }: { project: string; steps: Step[]; changed: "added" | "changed" | false; center?: boolean }) {
  const { job, failure, busy, start } = useJobs();
  const seconds = useElapsed(job?.startedAt);

  // 처음 손볼 단계부터 끝까지 돈다(앞 단계가 바뀌면 뒤 단계도 낡기 때문이다). 모두 최신이면 처음부터 다시 한다.
  const first = steps.findIndex((s) => s.status !== "fresh");
  const none = steps.every((s) => s.status === "missing");
  const fresh = first === -1;
  const list = steps.slice(fresh ? 0 : first).map((s) => s.kind);

  const begin = () => {
    const edited = steps.filter((s) => list.includes(s.kind) && s.edited).map((s) => KIND_LABEL[s.kind]);
    // 사람이 고친 결과를 덮어쓰기 전에 확인받는다.
    if (edited.length > 0 && !window.confirm(`직접 고친 내용이 있어요(${edited.join(", ")}). 다시 정리하면 고친 내용이 사라지고 AI가 새로 만들어요. 계속할까요?`)) return;
    if (edited.length === 0 && fresh && !window.confirm("지금 결과를 지우고 처음부터 다시 정리해요. 정리할 때마다 결과가 조금 달라질 수 있어요. 계속할까요?")) return;
    start(project, "all", list);
  };

  const label = none ? "정리 시작" : fresh || changed ? "다시 정리하기" : "이어서 정리하기";
  const order = toStages(list).map((stage) => stage.map((k) => KIND_LABEL[k]).join(" · ")).join(" → ");
  const all = job?.mode === "all";
  return (
    <div className={`flex min-w-0 flex-col gap-3 ${center ? "items-center text-center" : ""}`}>
      {!busy && !failure && (
        <span className={center ? "small muted" : "muted"}>
          {none
            ? `버튼 하나로 ${order} 순서로 끝까지 만들어요. ${aboutTime(estimateSeconds(list))} 걸려요.`
            : changed
              ? `${changed === "added" ? "새 인터뷰가 있어요." : "인터뷰가 바뀌었어요."} 다시 정리할까요? 지금 결과는 다시 정리하기 전까지 그대로 있어요.`
              : fresh
                ? "모두 최신이에요."
                : `아직 만들지 않았거나 다시 만들어야 하는 단계가 있어요. ${order} 순서로 ${aboutTime(estimateSeconds(list))} 걸려요.`}
        </span>
      )}
      <div className="acts items-center" style={center ? { justifyContent: "center" } : undefined}>
        {/* 정리 중에는 다시 누를 수 없다 */}
        <Button variant={fresh && !busy ? "sec" : "primary"} loading={busy} onClick={begin}>
          {busy ? (all ? "정리하는 중" : "만드는 중") : label}
        </Button>
      </div>
      <div aria-live="polite" className="w-full max-w-xl text-left empty:hidden">
        {job && (
          <Banner info>
            <span className="s13">
              {all ? (
                <>
                  {job.kinds.map((k) => (
                    <span key={k} className="mr-3 inline-block" style={{ fontWeight: job.current.includes(k) ? 700 : 400, opacity: job.done.includes(k) || job.current.includes(k) ? 1 : 0.6 }}>
                      {job.done.includes(k) ? "✓ " : ""}
                      {KIND_LABEL[k]}
                      {job.current.includes(k) && <span className="spin ml-1" style={{ width: 10, height: 10, verticalAlign: -1 }} aria-hidden="true" />}
                    </span>
                  ))}
                  <span className="inline-block whitespace-nowrap">
                    <b className="text-danger">{aboutTime(job.estimate)} 소요</b> <span aria-hidden="true">· {seconds}초 지남</span>
                  </span>
                  <span className="mt-[5px] block">정리하는 동안 다른 작업을 해도 괜찮아요. 단, 창을 닫거나 새로고침하면 정리가 멈춰요.</span>
                </>
              ) : (
                <>
                  {KIND_LABEL[job.kinds[0]]} 만드는 중이에요. {aboutTime(job.estimate)} 걸려요. 끝나면 이어서 정리할 수 있어요. <span aria-hidden="true">· {seconds}초 지남</span>
                </>
              )}
            </span>
          </Banner>
        )}
        {failure && !job && (
          <div className="flex flex-col items-start gap-2">
            <Banner alert>
              <span className="s13">
                <b>{KIND_LABEL[failure.kind]}에서 멈췄어요.</b> {failure.message} {failure.done.length > 0 && `앞 단계(${failure.done.map((k) => KIND_LABEL[k]).join(", ")})는 저장했어요.`}
              </span>
            </Banner>
            {failure.retry && (
              <Button small onClick={() => start(project, failure.mode, failure.rest)}>
                이 단계부터 다시 시도
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
