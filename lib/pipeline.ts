import "server-only";
import { getFull, getProject, getResults } from "./data";
import { isIdeation } from "./ideas";
import { AVAILABLE, hypothesesMark, interviewsChange, interviewsMark, statusOf, stepsFor, type Kind, type Now, type Status } from "./results";

// 프로젝트 화면들이 함께 쓰는 "지금 상태": 인터뷰, 결과, 단계마다 최신인지.
export async function getState(project: string) {
  // 조회는 세 번이다: 프로젝트, 결과, 전사본(발언 포함). 인터뷰 목록은 전사본 조회에서 꺼낸다(예전에는 목록을 따로 한 번 더 읽었다).
  const [info, full, results] = await Promise.all([getProject(project), getFull(project), getResults(project)]);
  const utterances = full.flatMap((t) => t.utterances);
  const transcripts = full.map((t) => ({ label: t.label, meta: t.meta, total: t.utterances.length, participant: t.utterances.filter((u) => u.role === "participant").length }));
  const hypotheses = info?.hypotheses ?? [];
  const now: Now = { interviews: interviewsMark(transcripts), hypotheses: hypothesesMark(hypotheses), results };
  // 코드 단계가 생기기 전에 만든 묶음(codes가 없다)은 화면에는 그대로 보이지만 "다시 만들기 필요"로 본다: [정리 시작]을 누르면 새 구조로 만들어진다.
  // 테마 종류(불편·니즈·장점)가 없는 것도 같은 식으로 본다.
  const body = results.insights?.body as { codes?: unknown; items?: { type?: unknown }[] } | undefined;
  const oldInsights = !!body && (!body.codes || (body.items ?? []).some((item) => !item.type));
  // 아이디어·컨셉 단계가 생기기 전에 만든 기능 결과(MVP만 있음)도 같은 식으로 본다.
  const oldFeatures = !!results.features && !isIdeation(results.features.body);
  // 스토리보드(4컷)가 생기기 전에 만든 JTBD도 같은 식으로 본다.
  const oldJtbd = ((results.persona_jtbd?.body as { items?: { cuts?: unknown }[] } | undefined)?.items ?? []).some((item) => !item.cuts);
  const status = (kind: Kind): { status: Status; reason?: string } => {
    const s = statusOf(kind, now);
    return ((kind === "insights" && oldInsights) || (kind === "features" && oldFeatures) || (kind === "persona_jtbd" && oldJtbd)) && s.status === "fresh" ? { status: "stale", reason: "old" } : s;
  };
  const steps = stepsFor(hypotheses.length > 0, AVAILABLE).map((kind) => ({ kind, status: status(kind).status, edited: results[kind]?.edited ?? false }));
  // 이미 만든 결과가 있는데 그 뒤로 인터뷰 목록이 바뀌었는가. added: 새 인터뷰가 있어요 / changed: 지웠거나 바뀌었어요 / false
  const change = results.insights ? interviewsChange(results.insights.source.interviews, now.interviews) : "same";
  const changed = change === "same" ? (false as const) : change;
  return { info, transcripts, results, utterances, hypotheses, status, steps, changed };
}
