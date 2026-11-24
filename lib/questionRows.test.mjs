import test from "node:test";
import assert from "node:assert/strict";
import { mockAnswers } from "./ai/fixture.ts";
import { parseAnswers } from "./cluster.ts";
import { buildQuestionRows } from "./questionRows.ts";

const u = (id, role = "participant") => ({ id, label: id[0], seq: 1, role, text: `발언 ${id}` });
const transcripts = ["A", "B", "C"].map((l) => ({
  label: l,
  meta: "",
  utterances: [u(`${l}-01`, "moderator"), u(`${l}-02`), u(`${l}-03`), u(`${l}-04`), u(`${l}-05`)],
}));
const utterances = transcripts.flatMap((t) => t.utterances);
const pk = new Map(utterances.map((x) => [x.id, `pk-${x.id}`]));
const QUESTIONS = ["첫 번째 질문이에요?", "두 번째 질문이에요?", "세 번째 질문이에요?"];

const build = (n = 3) => {
  const questions = QUESTIONS.slice(0, n);
  const parsed = parseAnswers(mockAnswers(transcripts, questions).output, n);
  assert.ok(parsed, "가짜 응답이 형식 검사를 통과해야 한다");
  return buildQuestionRows({ questions, answers: parsed.answers, discoveries: parsed.discoveries, utterances, pk });
};
const stances = (row) => row.evidence.map((e) => `${e.stance}:${e.status}`);

test("가짜 응답은 질문이 1개, 2개, 3개일 때 모두 형식 검사를 통과한다", () => {
  for (const n of [1, 2, 3]) assert.ok(parseAnswers(mockAnswers(transcripts, QUESTIONS.slice(0, n)).output, n));
});

test("질문마다 한 행(제목이 질문), 그 뒤에 인정된 근거가 있는 발견만 저장한다", () => {
  const { rows } = build();
  assert.deepEqual(rows.map((r) => r.kind), ["answer", "answer", "answer", "discovery", "discovery"]); // 근거가 인정되지 않은 발견은 저장하지 않는다
  assert.deepEqual(rows.slice(0, 3).map((r) => r.title), QUESTIONS); // 제목은 사용자가 쓴 질문이다(AI가 쓴 글이 아니다)
  assert.deepEqual(build(1).rows.map((r) => r.kind), ["answer", "discovery", "discovery"]);
});

test("질문 1은 지지 3 · 반대 1 · 섞인 말 1이 모두 원문과 일치하고 행 번호가 연결된다", () => {
  const [q1] = build().rows;
  assert.deepEqual(stances(q1), ["support:verified", "support:verified", "support:verified", "counter:verified", "mixed:verified"]);
  assert.ok(q1.evidence.every((e) => e.utterance_pk === `pk-${e.returned_id}`));
});

test("질문 2는 없는 번호와 진행자 번호가 근거 없음으로 남고, 연결된 발언이 없다", () => {
  const q2 = build().rows[1];
  assert.deepEqual(stances(q2), ["support:verified", "support:not_found", "counter:moderator"]);
  assert.deepEqual(q2.evidence.filter((e) => e.status !== "verified").map((e) => e.utterance_pk), [null, null]);
});

test("질문 3은 인정된 근거가 하나도 없다", () => {
  assert.deepEqual(stances(build().rows[2]), ["support:not_found"]);
});

test("탈락 기록: 번호와 이유, 어느 칸인지만 남기고 질문 문장은 적지 않는다", () => {
  const { dropped, verified, notFound, moderator } = build();
  assert.deepEqual({ verified, notFound, moderator }, { verified: 9, notFound: 3, moderator: 1 });
  assert.deepEqual(dropped.map((d) => [d.id, d.reason, d.cluster]), [
    ["Z-99", "not_found", "질문 2 · 지지"],
    ["A-01", "moderator", "질문 2 · 반대"],
    ["Z-98", "not_found", "질문 3 · 지지"],
    ["Z-77", "not_found", "(가짜 응답) 근거가 인정되지 않은 이야기"],
    ["", "no_verified", "(가짜 응답) 근거가 인정되지 않은 이야기"],
  ]);
  assert.doesNotMatch(JSON.stringify(dropped), /질문이에요/);
});

test("질문 밖의 발견: 여러 명이 말한 이야기와 한 명만 말한 이야기가 모두 저장된다", () => {
  const discoveries = build().rows.filter((r) => r.kind === "discovery");
  const labels = (row) => [...new Set(row.evidence.map((e) => e.returned_id[0]))];
  assert.deepEqual(discoveries.map((d) => labels(d).length), [2, 1]);
  assert.ok(discoveries.every((d) => d.evidence.every((e) => e.stance === "support")));
});
