import test from "node:test";
import assert from "node:assert/strict";
import { applyPatch, assemble, circles, isIdeation, knowLines, mvpOf, offerIdeas, sortedIdeas, toConcepts, toIdeation } from "./ideas.ts";

const themes = [{ title: "반납 확인의 불안", summary: "", ids: [], type: "pain" }, { title: "조작의 어려움", summary: "", ids: [], type: "pain" }];
const area = (theme, ideas) => ({ theme, opportunity: "기회", hmw: "어떻게 하면 …할 수 있을까?", scope: "fit", ideas });
const idea = (text, tag = "scamper") => ({ text, tag });

test("양 받기: 없는 테마·겹친 테마·빈 글을 버리고, 같은 글의 아이디어는 합치며, 투표와 고르기는 비워 둔다", () => {
  const r = toIdeation({ areas: [area(1, [idea("즉시 알림"), idea("즉시 알림"), idea(" ")]), area(1, [idea("겹친 테마")]), area(9, [idea("없는 테마")]), area(2, [idea("한 화면 대여", "reverse")])] }, themes);
  assert.deepEqual(r.areas.map((a) => a.theme), ["반납 확인의 불안", "조작의 어려움"]);
  assert.deepEqual(r.ideas.map((i) => [i.text, i.tag, i.area]), [["즉시 알림", "scamper", 0], ["한 화면 대여", "reverse", 1]]);
  assert.ok(r.ideas.every((i) => i.pick === false && i.mine === false && i.votes.join("") === ""), "AI는 투표와 고르기를 채우지 않는다");
  assert.ok(r.areas.every((a) => a.know === ""), "I know this는 AI가 채우지 않는다");
  assert.equal(toIdeation({ areas: [] }, themes), null);
  assert.equal(toIdeation({ areas: [{ ...area(1, [idea("x")]), scope: "적당" }] }, themes), null, "정해진 범위 값만");
  assert.equal(toIdeation({ areas: [area(1, [idea("x", "브레인스토밍")])] }, themes), null, "정해진 태그만");
});

test("컨셉 받기: 정확히 3개, 아이디어 번호는 보낸 목록의 번호를 원래 순번으로 바꾸고 없는 번호는 뺀다", () => {
  const c = (name, n = [1]) => ({ name, summary: "한 줄", features: ["기능 1", "기능 2", "기능 3", "기능 4"], idea_numbers: n, theme_numbers: [1, 7] });
  const out = toConcepts({ concepts: [c("가", [1, 2, 9]), c("나"), c("다")] }, [4, 8], themes);
  assert.deepEqual(out[0], { name: "가", summary: "한 줄", features: ["기능 1", "기능 2", "기능 3"], ideas: [4, 8], themes: ["반납 확인의 불안"] });
  assert.equal(toConcepts({ concepts: [c("가"), c("나")] }, [0], themes), null, "두 개면 버린다");
  assert.equal(toConcepts({ concepts: [c("가"), c(""), c("다")] }, [0], themes), null, "이름 없는 컨셉이 있으면 버린다");
});

test("자동 정리: AI가 컨셉에 쓴 아이디어를 임시로 고르고, MVP는 컨셉 ①의 핵심 기능이다", () => {
  const base = toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다")])] }, themes);
  const concepts = [{ name: "지금 꼭", summary: "", features: ["즉시 알림", "완료 표시"], ideas: [0, 2], themes: [] }, { name: "사이", summary: "", features: ["x"], ideas: [], themes: [] }, { name: "미래", summary: "", features: ["y"], ideas: [], themes: [] }];
  const auto = assemble(base, concepts, true);
  assert.deepEqual(auto.ideas.map((i) => i.pick), [true, false, true]);
  assert.equal(auto.draft, true);
  assert.deepEqual(auto.mvp.map((m) => m.title), ["즉시 알림", "완료 표시"]);
  assert.deepEqual(mvpOf([]), []);
  // 사람이 고른 뒤 다시 만들면 고른 표시는 그대로 두고 초안 표시만 푼다
  const picked = { ...base, ideas: base.ideas.map((x, i) => ({ ...x, pick: i === 1 })) };
  const byHand = assemble(picked, concepts, false);
  assert.deepEqual(byHand.ideas.map((i) => i.pick), [false, true, false]);
  assert.equal(byHand.draft, false);
  assert.equal(isIdeation(auto), true);
  assert.equal(isIdeation({ mvp: [], nice: [] }), false, "예전 구조");
});

test("사람이 하는 것: 정해진 값만 받는다", () => {
  const body = assemble(toIdeation({ areas: [area(1, [idea("가"), idea("나")])] }, themes), [], false);
  assert.equal(applyPatch(body, { type: "scope", index: 0, value: "wide" }).areas[0].scope, "wide");
  assert.equal(applyPatch(body, { type: "scope", index: 0, value: "아주 넓음" }), null);
  assert.equal(applyPatch(body, { type: "scope", index: 3, value: "wide" }), null, "없는 순번");
  assert.deepEqual(applyPatch(body, { type: "vote", index: 1, slot: 2, value: "o" }).ideas[1].votes, ["", "", "o", ""]);
  assert.equal(applyPatch(body, { type: "vote", index: 1, slot: 4, value: "o" }), null, "칸은 4개뿐");
  assert.equal(applyPatch(body, { type: "vote", index: 1, slot: 0, value: "◎" }), null);
  assert.equal(applyPatch(body, { type: "pick", index: 0, value: true }).ideas[0].pick, true);
  assert.equal(applyPatch(body, { type: "pick", index: 0, value: "yes" }), null);
  assert.equal(applyPatch(body, { type: "know", index: 0, value: "  내 해석  " }).areas[0].know, "내 해석");
  const added = applyPatch(body, { type: "add", area: 0, text: " 직접 낸 아이디어 ", tag: "shift" });
  assert.deepEqual(added.ideas.at(-1), { text: "직접 낸 아이디어", tag: "shift", area: 0, pick: false, votes: ["", "", "", ""], mine: true });
  assert.equal(applyPatch(body, { type: "add", area: 0, text: " ", tag: "shift" }), null);
  assert.equal(applyPatch(body, { type: "add", area: 0, text: "x", tag: "기타" }), null);
  assert.equal(applyPatch(body, { type: "ideas", value: [] }), null, "모르는 변경");
  assert.equal(applyPatch(body, null), null);
});

test("○가 많은 순으로 정렬하고, 컨셉 재료에는 고른 아이디어와 투표, 사람이 쓴 해석만 보낸다", () => {
  let body = assemble(toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다")])] }, themes), [], false);
  body = applyPatch(body, { type: "vote", index: 2, slot: 0, value: "o" });
  body = applyPatch(body, { type: "vote", index: 2, slot: 1, value: "o" });
  body = applyPatch(body, { type: "vote", index: 1, slot: 0, value: "o" });
  assert.equal(circles(body.ideas[2]), 2);
  assert.deepEqual(sortedIdeas(body.ideas, 0).map((x) => x.idea.text), ["다", "나", "가"]);
  body = applyPatch(body, { type: "pick", index: 2, value: true });
  const all = offerIdeas(body, false);
  assert.deepEqual(all.offered, [0, 1, 2]);
  const picked = offerIdeas(body, true);
  assert.deepEqual(picked.offered, [2]);
  assert.match(picked.text, /^1\. \[연산\] 다 .*투표 사용자 가치 ○, 비즈니스 가치 ○/);
  assert.equal(knowLines(body.areas), "");
  assert.equal(knowLines(applyPatch(body, { type: "know", index: 0, value: "확인이 아니라 요금이 무서운 것" }).areas), "- 반납 확인의 불안: 확인이 아니라 요금이 무서운 것");
});
