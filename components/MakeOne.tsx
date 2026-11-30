"use client";

import { KIND_OBJECT, SECONDS, aboutTime, type Kind } from "@/lib/results";
import { useJobs } from "./Jobs";
import { Button } from "./ui";

// 결과 하나만 만드는 버튼([정리 시작]에 들어 있지 않은 결과용). 실행은 공통 틀이 맡아서 다른 메뉴로 가도 계속되고, 끝나면 토스트로 알린다.
export function MakeOne({ project, kind }: { project: string; kind: Kind }) {
  const { job, busy, start } = useJobs();
  const mine = !!job?.kinds.includes(kind);
  return (
    <div className="flex flex-col items-center gap-3">
      <Button loading={mine} disabled={busy} title={busy && !mine ? "다른 작업이 끝난 뒤에 만들 수 있어요" : undefined} onClick={() => start(project, "one", [kind], "만들기")}>
        {mine ? "만드는 중" : "만들기"}
      </Button>
      <span className="small muted" aria-live="polite">
        {mine ? `${KIND_OBJECT[kind]} 만들고 있어요. ${aboutTime(SECONDS[kind])} 걸려요. 다른 메뉴를 봐도 계속돼요.` : busy ? "지금 다른 작업을 하고 있어요. 끝난 뒤에 만들 수 있어요." : ""}
      </span>
    </div>
  );
}
