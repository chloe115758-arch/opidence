import test from "node:test";
import assert from "node:assert/strict";
import { applyPatch, assemble, isIdeation, knowLines, mvpOf, offerIdeas, sortedIdeas, starsOf, toConcepts, toIdeation, withStars } from "./ideas.ts";

const themes = [{ title: "반납 확인의 불안", summary: "", ids: [], type: "pain" }, { title: "조작의 어려움", summary: "", ids: [], type: "pain" }];
const area = (theme, ideas) => ({ theme, opportunity: "기회", hmw: "어떻게 하면 …할 수 있을까?", scope: "fit", ideas });
const idea = (text, tag = "scamper") => ({ text, tag });

test("양 받기: 없는 테마·겹친 테마·빈 글을 버리고, 같은 글의 아이디어는 합치며, ★는 비워 둔다", () => {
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

test("자동 정리: AI가 고른 아이디어는 ★로 표시하지 않고, MVP는 컨셉 ①의 핵심 기능이다", () => {
  const base = toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다")])] }, themes);
  const concepts = [{ name: "지금 꼭", summary: "", features: ["즉시 알림", "완료 표시"], ideas: [0, 2], themes: [] }, { name: "사이", summary: "", features: ["x"], ideas: [], themes: [] }, { name: "미래", summary: "", features: ["y"], ideas: [], themes: [] }];
  const auto = assemble(base, concepts, true);
  assert.deepEqual(auto.ideas.map((i) => i.pick), [false, false, false], "★는 사람이 준 것만");
  assert.equal(starsOf(auto).size, 0);
  assert.equal(auto.draft, true);
  assert.deepEqual(auto.mvp.map((m) => m.title), ["즉시 알림", "완료 표시"]);
  assert.deepEqual(mvpOf([]), []);
  // 사람이 ★를 준 뒤 다시 만들면 ★는 그대로 두고 초안 표시만 푼다
  const starred = { ...base, ideas: base.ideas.map((x, i) => ({ ...x, pick: i === 1 })) };
  const byHand = assemble(starred, concepts, false);
  assert.deepEqual([...starsOf(byHand)], [1]);
  assert.equal(byHand.draft, false);
  assert.equal(isIdeation(auto), true);
  assert.equal(isIdeation({ mvp: [], nice: [] }), false, "예전 구조");
});

test("사람이 하는 것: ★(질문마다 3개까지)와 글자만 받는다", () => {
  const body = assemble(toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다"), idea("라")]), area(2, [idea("마")])] }, themes), [], true);
  let b = body;
  for (const index of [0, 1, 2]) b = applyPatch(b, { type: "star", index, value: true });
  assert.deepEqual([...starsOf(b)], [0, 1, 2]);
  assert.equal(applyPatch(b, { type: "star", index: 3, value: true }), null, "한 질문에 4번째 ★는 받지 않는다");
  assert.deepEqual([...starsOf(applyPatch(b, { type: "star", index: 4, value: true }))], [0, 1, 2, 4], "다른 질문에는 줄 수 있다");
  assert.deepEqual([...starsOf(applyPatch(b, { type: "star", index: 1, value: false }))], [0, 2]);
  assert.equal(applyPatch(body, { type: "star", index: 0, value: "yes" }), null);
  assert.equal(applyPatch(body, { type: "star", index: 9, value: true }), null, "없는 순번");
  for (const old of [{ type: "scope", index: 0, value: "wide" }, { type: "vote", index: 1, slot: 2, value: "o" }, { type: "pick", index: 0, value: true }]) assert.equal(applyPatch(body, old), null, "범위·투표·체크는 이제 받지 않는다");
  assert.equal(applyPatch(body, { type: "know", index: 0, value: "  내 해석  " }).areas[0].know, "내 해석");
  const added = applyPatch(body, { type: "add", area: 0, text: " 직접 낸 아이디어 ", tag: "shift" });
  assert.deepEqual(added.ideas.at(-1), { text: "직접 낸 아이디어", tag: "scamper", area: 0, pick: false, votes: ["", "", "", ""], mine: true }, "태그는 화면에서 받지 않는다");
  assert.equal(applyPatch(body, { type: "add", area: 0, text: " " }), null);
  assert.equal(applyPatch(body, { type: "ideas", value: [] }), null, "모르는 변경");
  assert.equal(applyPatch(body, null), null);
});

test("예전 결과: ○가 하나라도 있거나 체크된 아이디어를 ★로 읽고, 초안의 체크(AI가 한 것)는 세지 않는다", () => {
  const made = toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다"), idea("라"), idea("마")])] }, themes);
  const old = (draft, marks) => ({ areas: made.areas, concepts: [], draft, mvp: [], nice: [], ideas: made.ideas.map((x, i) => ({ ...x, pick: !!marks[i]?.pick, votes: marks[i]?.votes ?? x.votes })) });
  const o = (n) => ["o", "o", "o", "o"].map((v, i) => (i < n ? v : ""));
  assert.deepEqual([...starsOf(old(false, { 0: { pick: true }, 2: { votes: ["x", "o", "", ""] }, 3: { votes: ["x", "t", "", ""] } }))].sort(), [0, 2]);
  assert.deepEqual([...starsOf(old(true, { 0: { pick: true }, 2: { votes: o(1) } }))], [2], "초안의 체크는 AI가 임시로 한 것");
  // 4개가 해당하면 ○가 많은 순으로 3개만
  const many = old(false, { 0: { pick: true }, 1: { votes: o(1) }, 2: { votes: o(3) }, 3: { votes: o(2) } });
  assert.deepEqual([...starsOf(many)].sort(), [1, 2, 3]);
  // ★를 한 번 누르면 ★로 옮겨 저장한다(예전 투표는 지우지 않는다)
  const moved = applyPatch(many, { type: "star", index: 1, value: false });
  assert.equal(moved.stars, true);
  assert.deepEqual(moved.ideas.map((x) => x.pick), [false, false, true, true, false]);
  assert.deepEqual(moved.ideas[2].votes, o(3));
  assert.deepEqual(withStars(many).ideas.map((x) => x.pick), [false, true, true, true, false]);
});

test("★ 받은 것이 위로 오고, 컨셉 재료에는 ★를 준 아이디어와 사람이 쓴 메모만 보낸다", () => {
  let body = assemble(toIdeation({ areas: [area(1, [idea("가"), idea("나"), idea("다")])] }, themes), [], false);
  body = applyPatch(body, { type: "star", index: 2, value: true });
  assert.deepEqual(sortedIdeas(body, 0).map((x) => [x.idea.text, x.star]), [["다", true], ["가", false], ["나", false]]);
  assert.deepEqual(offerIdeas(body, false).offered, [0, 1, 2]);
  const starred = offerIdeas(body, true);
  assert.deepEqual(starred.offered, [2]);
  assert.match(starred.text, /^1\. \[연산\] 다 \(HMW: .*\)$/);
  assert.equal(knowLines(body.areas), "");
  assert.equal(knowLines(applyPatch(body, { type: "know", index: 0, value: "확인이 아니라 요금이 무서운 것" }).areas), "- 반납 확인의 불안: 확인이 아니라 요금이 무서운 것");
});
