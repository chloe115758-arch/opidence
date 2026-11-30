import test from "node:test";
import assert from "node:assert/strict";
import { SECONDS, aboutTime, estimateSeconds, toStages, codebook, pruneInsights, evidenceOf, hypothesesMark, idsOf, interviewsChange, interviewsMark, mergeEdit, outsideHypotheses, rankInsights, sourceFor, statusOf, stepsFor, toBody, verdictOf } from "./results.ts";

const u = (id, role = "participant") => ({ id, label: id.split("-")[0], seq: 1, role, text: `${id} 원문` });
const all = [u("A-02"), u("A-04"), u("B-02"), u("C-02"), u("D-02"), u("A-01", "moderator")];

test("근거: 없는 번호와 진행자 발언은 빼고, 참가자 수로 센다", () => {
  const e = evidenceOf(["A-02", "A-04", "B-02", "Z-99", "A-01"], all);
  assert.deepEqual(e.verified.map((v) => v.id), ["A-02", "A-04", "B-02"]);
  assert.deepEqual(e.participants, ["A", "B"]);
  assert.equal(e.dropped, 2);
});

test("가장 많이 나온 답변: 참가자 수 순, 같으면 발언 수 순, 그래도 같으면 원래 순서", () => {
  const items = [
    { title: "한 명이 두 번", summary: "", ids: ["A-02", "A-04"] },
    { title: "세 명", summary: "", ids: ["A-02", "B-02", "C-02"] },
    { title: "한 명 한 번", summary: "", ids: ["D-02"] },
    { title: "근거가 진행자뿐", summary: "", ids: ["A-01"] },
  ];
  assert.deepEqual(rankInsights(items, all).map((r) => r.item.title), ["세 명", "한 명이 두 번", "한 명 한 번", "근거가 진행자뿐"]);
});

test("가설 판정: 원문 대조를 통과한 참가자 수로 정한다", () => {
  const item = (support, counter, mixed = []) => ({ text: "가설", summary: "", support, counter, mixed });
  assert.equal(verdictOf(item(["A-02", "B-02", "C-02"], ["D-02"]), all).verdict, "agree", "3명 대 1명: 차이 2명");
  assert.equal(verdictOf(item(["A-02"], ["B-02", "C-02", "D-02"]), all).verdict, "disagree", "1명 대 3명");
  assert.equal(verdictOf(item(["A-02", "B-02"], []), all).verdict, "agree", "2명 대 0명");
  assert.equal(verdictOf(item([], ["A-02", "B-02"]), all).verdict, "disagree", "0명 대 2명");
  assert.equal(verdictOf(item(["A-02", "B-02"], ["C-02"]), all).verdict, "unknown", "2명 대 1명: 차이가 1명이면 근거 부족");
  assert.equal(verdictOf(item(["A-02", "B-02", "C-02"], ["D-02", "A-04"]), all).verdict, "unknown", "3명 대 2명도 근거 부족");
  assert.equal(verdictOf(item(["A-02"], []), all).verdict, "unknown", "합쳐서 2명 미만");
  assert.equal(verdictOf(item(["A-02"], ["B-02"]), all).verdict, "unknown", "지지와 반대가 같음");
  assert.equal(verdictOf(item(["A-02", "A-04"], []), all).verdict, "unknown", "같은 사람의 발언 두 개는 한 명");
  assert.equal(verdictOf(item(["Z-98", "Z-99", "A-01"], []), all).verdict, "unknown", "없는 번호와 진행자 발언은 세지 않는다");
  assert.equal(verdictOf(item([], [], ["A-02", "B-02", "C-02"]), all).verdict, "unknown", "섞인 말은 어느 쪽도 아니다");
});

test("가설 판정: 사람이 고친 값이 있으면 그 값을 쓴다", () => {
  const r = verdictOf({ text: "가설", summary: "", support: ["A-02", "B-02"], counter: [], mixed: [], verdict: "disagree" }, all);
  assert.equal(r.verdict, "disagree");
  assert.equal(r.byHand, true);
});

test("응답 받기: 코드 → 테마. 테마의 번호는 속한 코드에서 모으고, 한 코드는 한 테마에만 속한다", () => {
  const raw = {
    codes: [
      { c: 1, name: " 반납 완료 늦게 뜸 ", utterance_ids: ["A-02", "A-02", "B-02"] },
      { c: 2, name: "딸깍 소리 애매", utterance_ids: ["A-04"] },
      { c: 3, name: "이름만 있고 번호 없음", utterance_ids: [] },
      { c: 4, name: "어느 테마에도 없는 코드", utterance_ids: ["D-02"] },
      { c: 1, name: "번호가 겹친 코드", utterance_ids: ["C-02"] },
    ],
    themes: [
      { title: "반납 확인이 불안하다", type: "pain", definition: "반납이 끝났는지 모르는 경험. 반납 동작 자체의 어려움은 뺀다.", code_numbers: [1, 2, 9] },
      { title: "코드를 가로채려는 테마", type: "need", definition: "", code_numbers: [2, 3] },
      { title: "", type: "need", definition: "이름 없는 테마", code_numbers: [4] },
    ],
  };
  const body = toBody("insights", raw);
  assert.deepEqual(body.items, [{ title: "반납 확인이 불안하다", summary: "반납이 끝났는지 모르는 경험. 반납 동작 자체의 어려움은 뺀다.", ids: ["A-02", "B-02", "A-04"], type: "pain" }]);
  assert.deepEqual(body.codes, [
    { name: "반납 완료 늦게 뜸", ids: ["A-02", "B-02"], theme: 0 },
    { name: "딸깍 소리 애매", ids: ["A-04"], theme: 0 },
    { name: "어느 테마에도 없는 코드", ids: ["D-02"], theme: -1 },
  ]);
  assert.equal(toBody("insights", { codes: raw.codes, themes: [] }), null, "테마가 없으면 버린다");
  assert.equal(toBody("insights", { clusters: [] }), null, "예전 응답 모양은 받지 않는다");
  assert.equal(JSON.stringify(body).includes("quote"), false, "인용 문장을 담을 자리가 없다");
});

test("저장 전 대조: 없는 번호와 진행자 발언을 코드에서 빼고, 번호가 안 남은 코드는 버린다", () => {
  const body = {
    items: [{ title: "테마", summary: "정의", ids: ["A-02", "Z-99", "A-01"] }, { title: "빈 테마가 될 것", summary: "", ids: ["Z-98"] }],
    codes: [{ name: "살아남는 코드", ids: ["A-02", "Z-99", "A-01"], theme: 0 }, { name: "진행자뿐", ids: ["A-01"], theme: 0 }, { name: "없는 번호뿐", ids: ["Z-98"], theme: 1 }],
  };
  assert.deepEqual(pruneInsights(body, all), { items: [{ title: "테마", summary: "정의", ids: ["A-02"] }, { title: "빈 테마가 될 것", summary: "", ids: [] }], codes: [{ name: "살아남는 코드", ids: ["A-02"], theme: 0 }] });
  const old = { items: [{ title: "예전 묶음", summary: "", ids: ["Z-99"] }] };
  assert.equal(pruneInsights(old, all), old, "코드가 없는 예전 구조는 그대로 둔다");
});

test("코드북: 말한 참가자가 많은 순, 속한 테마 이름을 함께", () => {
  const body = { items: [{ title: "테마", summary: "", ids: [] }], codes: [{ name: "한 명", ids: ["A-02"], theme: 0 }, { name: "세 명", ids: ["A-04", "B-02", "C-02"], theme: -1 }] };
  assert.deepEqual(codebook(body, all).map((r) => [r.code.name, r.theme, r.evidence.participants.length]), [["세 명", null, 3], ["한 명", "테마", 1]]);
  assert.deepEqual(codebook({ items: [] }, all), []);
});

test("사람이 고친 내용: 코드 이름·테마 이름·정의만 바뀌고 번호와 소속은 그대로다", () => {
  const stored = { items: [{ title: "테마", summary: "정의", ids: ["A-02"] }], codes: [{ name: "코드", ids: ["A-02"], theme: 0 }] };
  const sent = { items: [{ title: "고친 테마", summary: "고친 정의", ids: ["Z-99"] }], codes: [{ name: "고친 코드", ids: ["B-02"], theme: 5 }, { name: "끼워 넣은 코드", ids: ["C-02"], theme: 0 }] };
  assert.deepEqual(mergeEdit(stored, sent), { items: [{ title: "고친 테마", summary: "고친 정의", ids: ["A-02"] }], codes: [{ name: "고친 코드", ids: ["A-02"], theme: 0 }] });
  assert.equal(mergeEdit(stored, { codes: [{ name: " " }] }).codes[0].name, "코드", "코드 이름은 비울 수 없다");
});

test("응답 받기: 가설 판정은 가설마다 정확히 하나씩 와야 한다", () => {
  const r = (h) => ({ h, summary: "요약", support_ids: ["A-02", "B-02"], counter_ids: ["B-02"], mixed_ids: [] });
  const body = toBody("hypotheses", { results: [r(2), r(1)] }, ["첫째", "둘째"]);
  assert.deepEqual(body.items.map((i) => i.text), ["첫째", "둘째"]);
  assert.deepEqual(body.items[0], { text: "첫째", summary: "요약", support: ["A-02"], counter: [], mixed: ["B-02"] }, "지지와 반대 양쪽에 온 번호는 섞인 말로");
  assert.equal(toBody("hypotheses", { results: [r(1)] }, ["첫째", "둘째"]), null);
  assert.equal(toBody("hypotheses", { results: [r(1), r(1)] }, ["첫째", "둘째"]), null);
});

test("응답 받기: 페르소나·기능·결론", () => {
  assert.equal(toBody("persona_goal", { personas: [] }), null);
  const p = toBody("persona_goal", { personas: [{ name: "출퇴근 정시형", summary: "요약", goals: ["목표", ""], pains: [], behaviors: ["행동"], utterance_ids: ["A-02"] }] });
  assert.deepEqual(p.items[0], { name: "출퇴근 정시형", summary: "요약", goals: ["목표"], pains: [], behaviors: ["행동"], ids: ["A-02"] });
  assert.equal(toBody("features", { mvp: [], nice: [] }), null);
  assert.equal(toBody("features", { mvp: [{ title: "기능", reason: "이유", utterance_ids: [] }], nice: [] }).mvp.length, 1);
  assert.equal(toBody("conclusion", { problem: " ", insights: [], proposals: [], strength: "", limits: [], utterance_ids: [] }), null);
  assert.equal(toBody("conclusion", { problem: "문제", insights: [], proposals: [], strength: " 이동 시간을 줄여 준다 ", limits: [], utterance_ids: [] }).strength, "이동 시간을 줄여 준다");
});

test("idsOf: body 안의 발언 번호를 모두 모은다(글자 목록은 세지 않는다)", () => {
  assert.deepEqual(idsOf({ items: [{ text: "가설", summary: "A-99", support: ["A-02"], counter: ["B-02"], mixed: [] }] }), ["A-02", "B-02"]);
  assert.deepEqual(idsOf({ problem: "문제", insights: ["A-04"], ids: ["C-02"] }), ["C-02"]);
});

test("낡음: 인터뷰·가설·앞 단계가 바뀌면 다시 만들기 필요", () => {
  const now = { interviews: interviewsMark([{ label: "A", total: 16 }]), hypotheses: hypothesesMark(["가설"]), results: {} };
  assert.equal(statusOf("insights", now).status, "missing");
  const stored = (kind, at) => ({ body: {}, edited: false, source: sourceFor(kind, now), updatedAt: at });
  now.results.insights = stored("insights", "t1");
  now.results.hypotheses = stored("hypotheses", "t1");
  now.results.persona_goal = stored("persona_goal", "t1");
  for (const k of ["insights", "hypotheses", "persona_goal"]) assert.equal(statusOf(k, now).status, "fresh", k);

  assert.deepEqual(statusOf("insights", { ...now, interviews: interviewsMark([{ label: "A", total: 16 }, { label: "B", total: 14 }]) }), { status: "stale", reason: "interviews" });
  assert.deepEqual(statusOf("hypotheses", { ...now, hypotheses: hypothesesMark(["고친 가설"]) }), { status: "stale", reason: "hypotheses" });
  assert.equal(statusOf("insights", { ...now, hypotheses: "고친 가설" }).status, "fresh", "가설을 고쳐도 묶음은 그대로다");
  // 인사이트를 다시 만들거나 고치면(시각이 바뀌면) 페르소나가 낡는다
  assert.deepEqual(statusOf("persona_goal", { ...now, results: { ...now.results, insights: { ...now.results.insights, updatedAt: "t2" } } }), { status: "stale", reason: "upstream" });
});

test("정리 순서: 가설이 없으면 가설 판정을 건너뛴다", () => {
  assert.deepEqual(stepsFor(true), ["insights", "hypotheses", "persona_goal", "features", "conclusion"]);
  assert.deepEqual(stepsFor(false), ["insights", "persona_goal", "features", "conclusion"]);
  assert.deepEqual(stepsFor(true, ["insights", "hypotheses"]), ["insights", "hypotheses"]);
});

test("사람이 고친 내용: 글자만 받고 발언 번호·가설 문장·항목 수는 바꿀 수 없다", () => {
  const stored = { items: [{ text: "가설", summary: "요약", support: ["A-02"], counter: [], mixed: [] }] };
  const sent = { items: [{ text: "바꾼 가설", summary: " 고친 요약 ", support: ["Z-99", "B-02"], counter: ["A-02"], mixed: [], verdict: "agree" }, { text: "끼워 넣은 항목" }], extra: 1 };
  assert.deepEqual(mergeEdit(stored, sent), { items: [{ text: "가설", summary: "고친 요약", support: ["A-02"], counter: [], mixed: [], verdict: "agree" }] });
  assert.equal(mergeEdit(stored, { items: [{ verdict: "맞음" }] }).items[0].verdict, undefined, "정해진 판정 값만 받는다");
  assert.equal(mergeEdit({ items: [{ ...stored.items[0], verdict: "agree" }] }, { items: [{ verdict: "auto" }] }).items[0].verdict, undefined, "auto는 규칙으로 되돌린다");
});

test("사람이 고친 내용: 제목은 비울 수 없고, 글자 목록은 줄을 더하거나 뺄 수 있다", () => {
  const stored = { items: [{ name: "이름", summary: "요약", goals: ["목표 1"], pains: [], behaviors: ["행동"], ids: ["A-02"] }] };
  const out = mergeEdit(stored, { items: [{ name: "  ", summary: "", goals: ["목표 1", " 목표 2 ", ""], pains: ["불편"], behaviors: [], ids: [] }] });
  assert.deepEqual(out, { items: [{ name: "이름", summary: "", goals: ["목표 1", "목표 2"], pains: ["불편"], behaviors: [], ids: ["A-02"] }] });
  assert.deepEqual(mergeEdit(stored, null), stored);
});

test("인터뷰 변화: 더해지기만 했으면 새 인터뷰, 지웠거나 바뀌었으면 바뀜", () => {
  assert.equal(interviewsChange("A:16,B:14", "A:16,B:14"), "same");
  assert.equal(interviewsChange("A:16,B:14", "A:16,B:14,C:12"), "added");
  assert.equal(interviewsChange("A:16,B:14", "A:16"), "changed");
  assert.equal(interviewsChange("A:16,B:14", "A:16,C:12"), "changed");
  assert.equal(interviewsChange(undefined, "A:16"), "same");
});

test("가설 밖의 발견: 가설의 근거로 쓰인 발언이 하나도 없는 묶음만, 여러 명과 한 명으로 나눈다", () => {
  const items = [
    { title: "가설과 겹침", summary: "", ids: ["A-02", "B-02"] },
    { title: "여러 명의 새 이야기", summary: "", ids: ["C-02", "D-02"] },
    { title: "한 명의 새 이야기", summary: "", ids: ["A-04"] },
    { title: "근거 없음", summary: "", ids: ["Z-99"] },
  ];
  const out = outsideHypotheses(items, [{ text: "가설", summary: "", support: ["A-02"], counter: [], mixed: [] }], all);
  assert.deepEqual(out.many.map((r) => r.item.title), ["여러 명의 새 이야기"]);
  assert.deepEqual(out.single.map((r) => r.item.title), ["한 명의 새 이야기"]);
});

test("응답 받기: 행동 아키타입은 행동·니즈·목표·힘든 점을 받고, JTBD는 상황과 잡 스토리가 있어야 한다", () => {
  const b = toBody("persona_behavior", { archetypes: [{ name: "미리 확인하는 사람", summary: "요약", behaviors: ["행동", ""], needs: ["니즈"], goals: [], pains: ["힘든 점"], utterance_ids: ["A-02"] }, { name: "", summary: "", behaviors: [], needs: [], goals: [], pains: [], utterance_ids: [] }] });
  assert.deepEqual(b.items, [{ name: "미리 확인하는 사람", summary: "요약", behaviors: ["행동"], needs: ["니즈"], goals: [], pains: ["힘든 점"], ids: ["A-02"] }]);
  assert.equal(toBody("persona_behavior", { personas: [] }), null, "예전 응답 모양은 받지 않는다");
  assert.equal(JSON.stringify(b).match(/나이|직업|성별/), null);
  const cut = (text, scene = "phone", ids = []) => ({ text, scene, utterance_ids: ids });
  const four = [cut("집을 나선다", "hurry", ["A-02"]), cut("앱을 본다"), cut("자전거가 없다", "missing", ["A-04", "A-04"]), cut("늦지 않게 도착한다", "done")];
  const j = toBody("persona_jtbd", { jobs: [{ situation: "출근길에", story: "늦지 않게 가고 싶다.", utterance_ids: ["A-02"], cuts: four }, { situation: "세 컷뿐", story: "문장", utterance_ids: [], cuts: four.slice(0, 3) }, { situation: "빈 컷", story: "문장", utterance_ids: [], cuts: [...four.slice(0, 3), cut(" ")] }, { situation: "", story: "x", utterance_ids: [], cuts: four }] });
  assert.deepEqual(j.items[0], { title: "출근길에", summary: "늦지 않게 가고 싶다.", ids: ["A-02"], cuts: [{ text: "집을 나선다", scene: "hurry", ids: ["A-02"] }, { text: "앱을 본다", scene: "phone", ids: [] }, { text: "자전거가 없다", scene: "missing", ids: ["A-04"] }, { text: "늦지 않게 도착한다", scene: "done", ids: [] }] });
  assert.deepEqual(j.items.slice(1), [{ title: "세 컷뿐", summary: "문장", ids: [] }, { title: "빈 컷", summary: "문장", ids: [] }], "4컷이 다 차지 않으면 문장만 남긴다");
  assert.equal(toBody("persona_jtbd", { jobs: [{ situation: "x", story: "y", utterance_ids: [], cuts: [cut("a", "자전거")] }] }), null, "정해진 장면 이름만");
  // 사람은 컷의 글만 고친다. 장면과 발언 번호는 바뀌지 않는다
  assert.deepEqual(mergeEdit(j, { items: [{ cuts: [{ text: "고친 글", scene: "done", ids: ["Z-99"] }] }] }).items[0].cuts[0], { text: "고친 글", scene: "hurry", ids: ["A-02"] });
  // 예전 "행동 변수" 결과의 정도(숫자)는 사람이 고쳐도 바뀌지 않는다
  const old = { items: [{ name: "이름", summary: "", scales: [{ label: "빈도", level: 5 }], behaviors: [], ids: [] }] };
  assert.deepEqual(mergeEdit(old, { items: [{ name: "고친 이름", scales: [{ label: "이용 빈도", level: 1 }] }] }).items[0].scales, [{ label: "이용 빈도", level: 5 }]);
});

test("테마 종류: 불편·니즈·장점만 받고, 사람이 고칠 때도 정해진 값만 받는다", () => {
  const codes = [{ c: 1, name: "코드", utterance_ids: ["A-02"] }];
  assert.equal(toBody("insights", { codes, themes: [{ title: "테마", type: "strength", definition: "", code_numbers: [1] }] }).items[0].type, "strength");
  assert.equal(toBody("insights", { codes, themes: [{ title: "테마", type: "기타", definition: "", code_numbers: [1] }] }), null);
  const stored = { items: [{ title: "테마", summary: "", ids: ["A-02"], type: "strength" }] };
  assert.equal(mergeEdit(stored, { items: [{ type: "pain" }] }).items[0].type, "pain");
  assert.equal(mergeEdit(stored, { items: [{ type: "최고" }] }).items[0].type, "strength");
  assert.equal(pruneInsights({ ...stored, codes: [{ name: "코드", ids: ["A-02"], theme: 0 }] }, all).items[0].type, "strength", "저장 전 대조가 종류를 지우지 않는다");
});

test("정리 순서: 서로의 결과를 재료로 쓰지 않는 단계만 함께 돈다", () => {
  assert.deepEqual(toStages(["insights", "hypotheses", "persona_goal", "features", "conclusion"]), [["insights", "hypotheses"], ["persona_goal"], ["features"], ["conclusion"]]);
  assert.deepEqual(toStages(["insights", "persona_goal", "features", "conclusion"]), [["insights"], ["persona_goal"], ["features"], ["conclusion"]], "가설이 없을 때");
  assert.deepEqual(toStages(["persona_goal", "features", "conclusion"]), [["persona_goal"], ["features"], ["conclusion"]], "중간부터 이어서");
  assert.deepEqual(toStages(["hypotheses"]), [["hypotheses"]]);
  assert.deepEqual(toStages([]), []);
});

test("걸리는 시간 안내: 함께 도는 단계는 긴 쪽만 세고 30초 단위로 올려 말한다", () => {
  assert.equal(estimateSeconds(["insights", "hypotheses", "persona_goal", "features", "conclusion"]), SECONDS.insights + SECONDS.persona_goal + SECONDS.features + SECONDS.conclusion, "묶기(45)와 가설 판정(20)은 함께 돌아 긴 쪽만 센다");
  assert.ok(SECONDS.insights > SECONDS.hypotheses);
  assert.equal(aboutTime(92), "약 2분");
  assert.equal(aboutTime(75), "약 1분 30초");
  assert.equal(aboutTime(45), "약 1분");
  assert.equal(aboutTime(12), "약 30초");
});

test("사람이 고친 내용(아이디어·컨셉): 글만 바뀌고 범위·태그·투표·고르기·바탕 테마·아이디어 번호는 그대로다", () => {
  const stored = {
    areas: [{ theme: "테마", opportunity: "기회", hmw: "어떻게 하면?", scope: "fit", know: "내 해석" }],
    ideas: [{ text: "아이디어", tag: "reverse", area: 0, pick: true, votes: ["o", "", "", ""], mine: false }],
    concepts: [{ name: "컨셉", summary: "한 줄", features: ["기능"], ideas: [], themes: ["테마"] }],
    draft: true,
  };
  const sent = {
    areas: [{ theme: "다른 테마", opportunity: "고친 기회", hmw: " ", scope: "wide", know: "남이 쓴 해석" }],
    ideas: [{ text: "고친 아이디어", tag: "shift", area: 5, pick: false, votes: ["x", "x", "x", "x"], mine: true }],
    concepts: [{ name: "고친 컨셉", summary: "고친 한 줄", features: ["기능 1", "기능 2"], ideas: ["끼워 넣기", 3], themes: ["없는 테마"] }],
    draft: false,
  };
  assert.deepEqual(mergeEdit(stored, sent), {
    areas: [{ theme: "테마", opportunity: "고친 기회", hmw: "어떻게 하면?", scope: "fit", know: "내 해석" }],
    ideas: [{ text: "고친 아이디어", tag: "reverse", area: 0, pick: true, votes: ["o", "", "", ""], mine: false }],
    concepts: [{ name: "고친 컨셉", summary: "고친 한 줄", features: ["기능 1", "기능 2"], ideas: [], themes: ["테마"] }],
    draft: true,
  });
  // 화면이 한 부분(컨셉)만 보내면 나머지는 그대로 남는다
  assert.deepEqual(mergeEdit(stored, { concepts: [{ name: "이름만" }] }).ideas, stored.ideas);
});
