"use client";

import { useEffect, useState, useTransition } from "react";
import { runStep } from "@/app/projects/[id]/actions";
import { networkFailure } from "@/lib/network-failure";
import { KIND_LABEL, KIND_OBJECT, type Kind, type Status } from "@/lib/results";
import { Banner, Button, toast } from "./ui";

export type Step = { kind: Kind; status: Status; edited: boolean };

// [정리 시작]: 묶기 → 가설 판정 → … 을 차례로 실행한다. 단계가 끝날 때마다 저장되므로 화면의 진행 현황이 단계마다 채워진다.
// 한 단계가 실패하면 거기서 멈추고 그 단계부터 다시 시도할 수 있다. 창을 닫으면 멈추고, 저장된 단계는 남는다.
// 낡은 결과를 자동으로 다시 만들지 않는다: 새 인터뷰가 있으면 알리기만 하고, 누르면 다시 정리한다(D-08).
// changed: 정리한 뒤로 인터뷰가 바뀌었는가. added(새 인터뷰가 올라옴), changed(지웠거나 바뀜), false
export function Pipeline({ project, steps, changed, center }: { project: string; steps: Step[]; changed: "added" | "changed" | false; center?: boolean }) {
  const [current, setCurrent] = useState<Kind | null>(null);
  const [done, setDone] = useState<Kind[]>([]);
  const [failed, setFailed] = useState<{ kind: Kind; message: string; retry: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!current) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [current]);

  // 처음 손볼 단계부터 끝까지 돈다(앞 단계가 바뀌면 뒤 단계도 낡기 때문이다). 모두 최신이면 처음부터 다시 한다.
  const first = steps.findIndex((s) => s.status !== "fresh");
  const none = steps.every((s) => s.status === "missing");
  const fresh = first === -1;

  const run = (list: Kind[]) => {
    setFailed(null);
    setDone([]);
    start(async () => {
      for (const kind of list) {
        setSeconds(0);
        setCurrent(kind);
        let result;
        try {
          result = await runStep(project, kind);
        } catch {
          const f = networkFailure("analysis");
          result = { ok: false as const, message: f.message, retry: f.retry };
        }
        if (!result.ok) {
          setCurrent(null);
          return setFailed({ kind, message: result.message, retry: result.retry });
        }
        setDone((d) => [...d, kind]);
      }
      setCurrent(null);
      toast("정리를 마쳤어요");
    });
  };

  const begin = () => {
    const list = steps.slice(fresh ? 0 : first).map((s) => s.kind);
    const edited = steps.filter((s) => list.includes(s.kind) && s.edited).map((s) => KIND_LABEL[s.kind]);
    // 사람이 고친 결과를 덮어쓰기 전에 확인받는다.
    if (edited.length > 0 && !window.confirm(`직접 고친 내용이 있어요(${edited.join(", ")}). 다시 정리하면 고친 내용이 사라지고 AI가 새로 만들어요. 계속할까요?`)) return;
    if (edited.length === 0 && fresh && !window.confirm("지금 결과를 지우고 처음부터 다시 정리해요. 정리할 때마다 결과가 조금 달라질 수 있어요. 계속할까요?")) return;
    run(list);
  };

  const label = none ? "정리 시작" : fresh ? "다시 정리하기" : changed ? "다시 정리하기" : "이어서 정리하기";
  const names = steps.map((s) => KIND_LABEL[s.kind]).join(" → ");
  return (
    <div className={`flex min-w-0 flex-col gap-3 ${center ? "items-center text-center" : ""}`}>
      {!pending && !failed && (
        <span className={center ? "small muted" : "muted"}>
          {none
            ? `버튼 하나로 ${names} 순서로 끝까지 만들어요. 한 단계에 보통 15~30초 걸려요.`
            : changed
              ? `${changed === "added" ? "새 인터뷰가 있어요." : "인터뷰가 바뀌었어요."} 다시 정리할까요? 지금 결과는 다시 정리하기 전까지 그대로 있어요.`
              : fresh
                ? "모두 최신이에요."
                : "아직 만들지 않았거나 다시 만들어야 하는 단계가 있어요."}
        </span>
      )}
      <div className="acts items-center" style={center ? { justifyContent: "center" } : undefined}>
        <Button variant={fresh ? "sec" : "primary"} loading={pending} onClick={begin}>
          {pending ? "정리하는 중" : label}
        </Button>
      </div>
      <div aria-live="polite" className="w-full max-w-xl text-left empty:hidden">
        {pending && current && (
          <Banner info>
            <span className="s13">
              {steps.map((s) => (
                <span key={s.kind} className="mr-3 inline-block" style={{ fontWeight: s.kind === current ? 700 : 400, opacity: done.includes(s.kind) || s.kind === current ? 1 : 0.6 }}>
                  {done.includes(s.kind) ? "✓ " : ""}
                  {KIND_LABEL[s.kind]}
                </span>
              ))}
              <span className="block">
                {KIND_OBJECT[current]} 만들고 있어요. 창을 닫지 말고 기다려 주세요. <span aria-hidden="true">· {seconds}초</span>
              </span>
            </span>
          </Banner>
        )}
        {failed && !pending && (
          <div className="flex flex-col items-start gap-2">
            <Banner alert>
              <span className="s13">
                <b>{KIND_LABEL[failed.kind]}에서 멈췄어요.</b> {failed.message} {done.length > 0 && `앞 단계(${done.map((k) => KIND_LABEL[k]).join(", ")})는 저장했어요.`}
              </span>
            </Banner>
            {failed.retry && (
              <Button small onClick={() => run(steps.slice(steps.findIndex((s) => s.kind === failed.kind)).map((s) => s.kind))}>
                이 단계부터 다시 시도
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
