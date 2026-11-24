// 질문 기반 분석(프롬프트 v2)의 결과를 DB에 넣을 모양(replace_insights의 p_clusters)으로 만든다. AI 호출과 DB를 모르는 순수 함수라 테스트에서 그대로 부른다.
// 근거 규칙은 묶음과 같다: AI가 돌려준 발언 번호를 원문과 정확히 대조하고(checkEvidence), 없는 번호와 진행자 발언은 걸러 "근거 없음"으로 남긴다.
import { discoveryGroup, type Answer, type Discovery } from "./cluster.ts";
import { checkEvidence, participantsOf, type Checked } from "./evidence.ts";
import type { Utterance } from "./types";

export type Stance = "support" | "counter" | "mixed";
export type EvidenceRow = { returned_id: string; status: Checked["status"]; utterance_pk: string | null; stance: Stance };
export type InsightRow = { kind: "answer" | "discovery"; title: string; summary: string; evidence: EvidenceRow[] };
// 분석 기록(analysis_runs.dropped)에 남기는 탈락 목록. 질문 문장은 쓰지 않는다: "질문 2 · 반대"처럼 번호와 칸만 적는다.
export type Dropped = { id: string; reason: "not_found" | "moderator" | "no_verified"; cluster: string };

const STANCE_LABEL: Record<Stance, string> = { support: "지지", counter: "반대", mixed: "섞임" };

export function buildQuestionRows({
  questions,
  answers,
  discoveries,
  utterances,
  pk,
}: {
  questions: string[];
  answers: Answer[];
  discoveries: Discovery[];
  utterances: Utterance[];
  pk: Map<string, string>; // 발언 ID → DB 행 번호
}): { rows: InsightRow[]; verified: number; notFound: number; moderator: number; dropped: Dropped[] } {
  const dropped: Dropped[] = [];
  let verified = 0;
  const link = (ids: string[], stance: Stance, where: string) => {
    const checked = ids.map((id) => checkEvidence(id, utterances));
    const evidence = checked.map((c): EvidenceRow => {
      if (c.status === "verified") verified++;
      else dropped.push({ id: c.id, reason: c.status, cluster: where });
      return { returned_id: c.id, status: c.status, utterance_pk: c.status === "verified" ? (pk.get(c.id) ?? null) : null, stance };
    });
    return { checked, evidence };
  };

  const rows: InsightRow[] = answers.map((a) => {
    const part = (stance: Stance, ids: string[]) => link(ids, stance, `질문 ${a.q} · ${STANCE_LABEL[stance]}`).evidence;
    return { kind: "answer", title: questions[a.q - 1], summary: a.answer, evidence: [...part("support", a.support), ...part("counter", a.counter), ...part("mixed", a.mixed)] };
  });

  for (const d of discoveries) {
    const { checked, evidence } = link(d.utterance_ids, "support", d.title);
    // 인정된 근거가 하나도 없는 발견은 보여 줄 것이 없어 저장하지 않는다(기록에만 남는다).
    if (discoveryGroup(participantsOf(checked).length) === "none") dropped.push({ id: "", reason: "no_verified", cluster: d.title });
    else rows.push({ kind: "discovery", title: d.title, summary: d.summary, evidence });
  }

  return { rows, verified, notFound: dropped.filter((d) => d.reason === "not_found").length, moderator: dropped.filter((d) => d.reason === "moderator").length, dropped };
}
