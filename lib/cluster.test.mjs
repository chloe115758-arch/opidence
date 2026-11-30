import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  MAX_CLUSTERS, MAX_DISCOVERIES, MAX_QUESTION, MAX_QUESTIONS, cleanQuestions, discoveryGroup, evidenceLevel, formatQuestions, formatTranscripts,
  latestPrompt, parseAnswers, parseClusters, promptVersion, splitStances,
} from "./cluster.ts";

const cluster = (over = {}) => ({ title: "제목", summary: "요약", utterance_ids: ["A-02"], ...over });

test("형식이 맞는 응답은 그대로 받는다", () => {
  assert.deepEqual(parseClusters({ clusters: [cluster()] }), [cluster()]);
  assert.deepEqual(parseClusters({ clusters: [] }), []);
});

test("없는 ID나 이상한 ID도 문자열이면 받는다(대조는 다음 단계에서 한다). 고치지 않는다", () => {
  const ids = ["Z-99", "a-04", " A-02"];
  assert.deepEqual(parseClusters({ clusters: [cluster({ utterance_ids: ids })] })[0].utterance_ids, ids);
});

test("한 묶음 안의 같은 ID는 하나로 합친다", () => {
  assert.deepEqual(parseClusters({ clusters: [cluster({ utterance_ids: ["A-02", "B-04", "A-02"] })] })[0].utterance_ids, ["A-02", "B-04"]);
});

test("형식이 틀리면 통째로 버린다", () => {
  const nine = Array.from({ length: MAX_CLUSTERS + 1 }, () => cluster());
  for (const bad of [
    null,
    "문자열",
    {},
    { clusters: nine }, // 묶음 9개
    { clusters: [cluster({ title: "" })] },
    { clusters: [cluster({ title: "가".repeat(201) })] },
    { clusters: [cluster({ utterance_ids: "A-02" })] },
    { clusters: [cluster({ utterance_ids: [4] })] },
    { clusters: [cluster({ quote: "인용 문장" })] }, // 정해지지 않은 키(인용 문장 자리)는 받지 않는다
    { clusters: [{ title: "제목", summary: "요약" }] },
  ])
    assert.equal(parseClusters(bad), null, JSON.stringify(bad)?.slice(0, 60));
  assert.equal(parseClusters({ clusters: nine.slice(0, MAX_CLUSTERS) }).length, MAX_CLUSTERS);
});

test("전사본은 화자와 발언 ID를 붙여 보낸다", () => {
  const text = formatTranscripts([
    {
      label: "A",
      meta: "20대",
      utterances: [
        { id: "A-01", label: "A", seq: 1, role: "moderator", text: "언제 쓰세요?" },
        { id: "A-02", label: "A", seq: 2, role: "participant", text: "매일요." },
      ],
    },
  ]);
  assert.equal(text, "<전사본>\n[참가자 A | 20대]\nA-01 진행자: 언제 쓰세요?\nA-02 참가자 A: 매일요.\n</전사본>");
});

test("프롬프트는 가장 아래 버전을 쓴다", () => {
  assert.deepEqual(latestPrompt("# 제목\n## v1\n설명\n```text\n첫째\n```\n## v2\n```\n둘째\n줄\n```\n"), { version: "v2", text: "둘째\n줄" });
  assert.equal(latestPrompt("# 버전 없음"), null);
  assert.equal(latestPrompt("## v1\n코드 블록 없음"), null);
});

const promptFile = fs.readFileSync(new URL("../prompts/묶음.md", import.meta.url), "utf8");

test("프롬프트 버전을 정해서 꺼낸다(최신이 자동으로 쓰이지 않는다)", () => {
  const md = "# 제목\n## v1\n설명\n```text\n첫째\n```\n## v2\n```\n둘째\n줄\n```\n";
  assert.deepEqual(promptVersion(md, "v1"), { version: "v1", text: "첫째" });
  assert.deepEqual(promptVersion(md, "v2"), { version: "v2", text: "둘째\n줄" });
  assert.equal(promptVersion(md, "v3"), null);
  assert.equal(promptVersion("## v1\n코드 블록 없음", "v1"), null);
});

test("저장된 프롬프트 파일: v1과 v2가 모두 있고 인용 문장을 요구하지 않는다", () => {
  for (const v of ["v1", "v2"]) {
    const prompt = promptVersion(promptFile, v);
    assert.equal(prompt?.version, v);
    assert.match(prompt.text, /ID로만/);
  }
});

test("v1은 이전 그대로 묶음 형식을 요구한다(v2가 더해져도 바뀌지 않는다)", () => {
  const v1 = promptVersion(promptFile, "v1").text;
  assert.match(v1, /utterance_ids/);
  assert.doesNotMatch(v1, /support_ids|counter_ids|mixed_ids|<질문>/);
});

test("v2는 반대의 기준과 섞인 말을 담고, 전해 들은 말·추측을 거르는 지시는 넣지 않는다(질문의 효과만 비교하려고)", () => {
  const v2 = promptVersion(promptFile, "v2").text;
  for (const part of ["반대로 본다: 질문의 전제와 다른 경험, 같은 상황에 대한 다른 평가", "반대로 보지 않는다: 다른 주제의 불만, 질문에 답하지 않는 말, 진행자 발언", "mixed_ids에만 넣고", "support_ids", "counter_ids"])
    assert.ok(v2.includes(part), `v2에 "${part}"가 없다`);
  assert.doesNotMatch(v2, /전해 들은|들은 말|추측|소문/);
});

// ───────── 리서치 질문 ─────────

test("질문 검사: 빈 칸은 버리고 앞뒤 공백은 정리한다. 질문이 없으면 묶음 모드(빈 배열)다", () => {
  assert.deepEqual(cleanQuestions(undefined), { ok: true, questions: [] });
  assert.deepEqual(cleanQuestions(["", "  "]), { ok: true, questions: [] });
  assert.deepEqual(cleanQuestions(["  반납은 어땠나요?  ", "", "무엇이 불편했나요?"]), { ok: true, questions: ["반납은 어땠나요?", "무엇이 불편했나요?"] });
});

test("질문 검사: 4개째, 200자 초과, 이상한 모양은 막고 이유를 알린다", () => {
  assert.equal(MAX_QUESTIONS, 3);
  assert.deepEqual(cleanQuestions(["가", "나", "다", "라"]), { ok: false, message: "질문은 3개까지 쓸 수 있어요." });
  assert.equal(cleanQuestions(["가", "가".repeat(MAX_QUESTION)]).ok, true); // 정확히 200자는 된다
  assert.deepEqual(cleanQuestions(["", "가".repeat(MAX_QUESTION + 1)]), { ok: false, message: "2번째 질문은 200자까지 쓸 수 있어요. 지금은 201자예요." }); // 번호는 입력한 칸 기준
  for (const bad of ["문자열", [1], [null], { 0: "가" }]) assert.equal(cleanQuestions(bad).ok, false);
});

test("질문은 번호를 붙여 <질문> 안에 보낸다", () => {
  assert.equal(formatQuestions(["반납은 어땠나요?", "무엇이 불편했나요?"]), "<질문>\n1. 반납은 어땠나요?\n2. 무엇이 불편했나요?\n</질문>");
});

const answer = (over = {}) => ({ q: 1, answer: "답", support_ids: ["A-02"], counter_ids: [], mixed_ids: [], ...over });
const answers = (list, discoveries = []) => ({ answers: list, discoveries });

test("질문 답 응답: 형식이 맞으면 질문 순서로 받고, 근거 번호는 고치지 않는다", () => {
  const r = parseAnswers(answers([answer({ q: 2, support_ids: ["z-9"] }), answer({ q: 1 })], [cluster()]), 2);
  assert.deepEqual(r.answers.map((a) => a.q), [1, 2]);
  assert.deepEqual(r.answers[1].support, ["z-9"]);
  assert.equal(r.discoveries.length, 1);
});

test("질문 답 응답: 질문 수와 번호가 맞지 않거나 형식이 틀리면 통째로 버린다", () => {
  assert.equal(parseAnswers(answers([answer()]), 2), null); // 하나 모자람
  assert.equal(parseAnswers(answers([answer(), answer()]), 2), null); // 번호 1이 두 번
  assert.equal(parseAnswers(answers([answer({ q: 3 })]), 1), null); // 번호가 1이 아님
  assert.equal(parseAnswers(answers([answer({ answer: "" })]), 1), null);
  assert.equal(parseAnswers(answers([answer({ answer: "가".repeat(501) })]), 1), null);
  assert.equal(parseAnswers(answers([answer({ extra: 1 })]), 1), null);
  assert.equal(parseAnswers({ answers: [answer()] }, 1), null); // discoveries 없음
  assert.equal(parseAnswers(answers([answer()], Array(MAX_DISCOVERIES + 1).fill(cluster())), 1), null);
  assert.equal(parseAnswers("글", 1), null);
});

test("지지·반대·섞인 말 정리: 중복은 합치고, 양쪽에 온 번호와 섞인 말에 있는 번호는 섞인 말로 모은다", () => {
  assert.deepEqual(splitStances({ support: ["A-01", "A-01", "B-01"], counter: ["C-01"], mixed: [] }), { support: ["A-01", "B-01"], counter: ["C-01"], mixed: [] });
  assert.deepEqual(splitStances({ support: ["E-14", "A-01"], counter: ["E-14", "C-01"], mixed: [] }), { support: ["A-01"], counter: ["C-01"], mixed: ["E-14"] });
  assert.deepEqual(splitStances({ support: ["B-01"], counter: ["B-01"], mixed: ["B-01", "D-01"] }), { support: [], counter: [], mixed: ["B-01", "D-01"] });
});

test("근거의 정도: 인정된 지지가 0개면 none, 2개 이하면 weak, 3개 이상이면 ok", () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(evidenceLevel), ["none", "weak", "weak", "ok", "ok"]);
});

test("질문 밖의 발견: 2명 이상이면 many, 1명이면 single(접어서 보여 줌), 0명이면 none(저장하지 않음)", () => {
  assert.deepEqual([3, 2, 1, 0].map(discoveryGroup), ["many", "many", "single", "none"]);
});

test("프롬프트 버전: v3.1처럼 작게 고친 버전도 따로 꺼낸다", () => {
  const md = "머리말\n\n## v3\n\n```text\n셋\n```\n\n## v3.1\n\n고친 이유\n\n```text\n셋 점 일\n```\n";
  assert.deepEqual(promptVersion(md, "v3"), { version: "v3", text: "셋" });
  assert.deepEqual(promptVersion(md, "v3.1"), { version: "v3.1", text: "셋 점 일" });
  assert.equal(promptVersion(md, "v3.2"), null);
  assert.deepEqual(latestPrompt(md), { version: "v3.1", text: "셋 점 일" });
});

test("prompts/묶음.md에 v2 서비스가 쓰는 버전(v3.1)이 있다", () => {
  const md = fs.readFileSync(new URL("../prompts/묶음.md", import.meta.url), "utf8");
  const p = promptVersion(md, "v3.1");
  assert.ok(p && p.text.includes("15~25개") && p.text.includes("명사구"));
  assert.ok(promptVersion(md, "v1") && promptVersion(md, "v3"), "예전 버전은 지우지 않는다");
});
