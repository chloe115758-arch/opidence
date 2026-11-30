"use client";

import { useEffect, useState, useTransition } from "react";
import { runStep } from "@/app/projects/[id]/actions";
import { networkFailure } from "@/lib/network-failure";
import { KIND_OBJECT, type Kind } from "@/lib/results";
import { Banner, Button, toast } from "./ui";

// 결과 하나만 만드는 버튼([정리 시작]에 들어 있지 않은 결과용).
export function MakeOne({ project, kind }: { project: string; kind: Kind }) {
  const [problem, setProblem] = useState<{ message: string; retry: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pending) return;
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [pending]);
  const make = () => {
    setProblem(null);
    setSeconds(0);
    start(async () => {
      try {
        const r = await runStep(project, kind);
        if (r.ok) toast(`${KIND_OBJECT[kind]} 만들었어요`);
        else setProblem({ message: r.message, retry: r.retry });
      } catch {
        const f = networkFailure("analysis");
        setProblem({ message: f.message, retry: f.retry });
      }
    });
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <Button loading={pending} onClick={make}>
        {pending ? "만드는 중" : "만들기"}
      </Button>
      <div aria-live="polite" className="max-w-xl text-left empty:hidden">
        {pending && (
          <Banner info>
            <span className="s13">
              {KIND_OBJECT[kind]} 만들고 있어요. <span aria-hidden="true">· {seconds}초</span>
            </span>
          </Banner>
        )}
        {problem && !pending && (
          <Banner alert>
            <span className="s13">{problem.message}</span>
          </Banner>
        )}
      </div>
    </div>
  );
}
