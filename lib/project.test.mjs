import test from "node:test";
import assert from "node:assert/strict";
import { MAX_HYPOTHESIS, MAX_NAME, MAX_PURPOSE, cleanProject, isProjectId } from "./project.ts";

const input = (over = {}) => ({ name: "따릉이 앱 인터뷰", purpose: "", hypotheses: [], ...over });

test("이름만 있어도 만들 수 있다(목적과 가설은 선택)", () => {
  assert.deepEqual(cleanProject(input()), { ok: true, project: { name: "따릉이 앱 인터뷰", purpose: "", hypotheses: [] } });
});

test("앞뒤 공백을 지우고 빈 가설 칸은 버린다", () => {
  const r = cleanProject(input({ name: "  이름 ", purpose: " 목적 ", hypotheses: ["", " 가설 1 ", "  "] }));
  assert.deepEqual(r, { ok: true, project: { name: "이름", purpose: "목적", hypotheses: ["가설 1"] } });
});

test("이름이 없거나 공백뿐이면 거부한다", () => {
  assert.equal(cleanProject(input({ name: "   " })).ok, false);
});

test("길이 제한: 경계값은 받고 한 글자 넘으면 거부한다", () => {
  assert.equal(cleanProject(input({ name: "가".repeat(MAX_NAME) })).ok, true);
  assert.equal(cleanProject(input({ name: "가".repeat(MAX_NAME + 1) })).ok, false);
  assert.equal(cleanProject(input({ purpose: "가".repeat(MAX_PURPOSE + 1) })).ok, false);
  assert.equal(cleanProject(input({ hypotheses: ["가".repeat(MAX_HYPOTHESIS)] })).ok, true);
});

test("너무 긴 가설은 사용자가 쓴 칸 번호로 알린다", () => {
  const r = cleanProject(input({ hypotheses: ["", "가".repeat(MAX_HYPOTHESIS + 1)] }));
  assert.equal(r.ok, false);
  assert.match(r.message, /^2번째 가설/);
});

test("채운 가설이 3개를 넘으면 거부한다", () => {
  assert.equal(cleanProject(input({ hypotheses: ["1", "2", "3"] })).ok, true);
  assert.equal(cleanProject(input({ hypotheses: ["1", "2", "3", "4"] })).ok, false);
});

test("모양이 다른 입력은 거부한다", () => {
  for (const raw of [null, "x", {}, input({ name: 1 }), input({ hypotheses: "가설" }), input({ hypotheses: [1] })]) assert.equal(cleanProject(raw).ok, false);
});

test("프로젝트 id는 uuid 모양만 받는다", () => {
  assert.equal(isProjectId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), true);
  assert.equal(isProjectId("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"), true);
  for (const v of ["", "new", "1", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa; drop", null, undefined, 1]) assert.equal(isProjectId(v), false);
});
