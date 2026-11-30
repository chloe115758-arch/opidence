import type { ReactNode } from "react";
import type { getState } from "@/lib/pipeline";
import { KIND_LABEL, type Kind } from "@/lib/results";
import { EmptyCard, LockedCard } from "./Page";
import { Pipeline } from "./Pipeline";

type State = Awaited<ReturnType<typeof getState>>;

// 페르소나·기능 도출·결론 화면의 앞 조건. 인터뷰나 인사이트가 없으면 잠금 화면, 이 결과만 없으면 [정리 시작]을 보여 준다.
// 보여 줄 결과가 있으면 null을 돌려준다(화면이 결과를 그린다).
export function gate(state: State, id: string, kind: Kind, topic: string): ReactNode | null {
  const title = KIND_LABEL[kind];
  if (state.transcripts.length === 0 || !state.results.insights)
    return <LockedCard base={`/projects/${id}`} title={title} topic={topic} interviews={state.transcripts.length} insights={state.results.insights ? 1 : 0} />;
  if (!state.results[kind])
    return <EmptyCard ill="logo" title={`아직 ${title}${kind === "persona_goal" ? "가" : "이"} 없어요`} desc="인터뷰와 인사이트는 준비됐어요." extra={<Pipeline project={id} steps={state.steps} changed={state.changed} center />} />;
  return null;
}
