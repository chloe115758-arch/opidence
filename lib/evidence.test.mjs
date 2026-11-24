import test from "node:test";
import assert from "node:assert/strict";
import { checkEvidence, participantsOf } from "./evidence.ts";

const utterances = [
  { id: "A-01", label: "A", seq: 1, role: "moderator", text: "질문" },
  { id: "A-02", label: "A", seq: 2, role: "participant", text: "답" },
];

test("참가자 발언 ID만 근거로 인정한다", () => {
  assert.equal(checkEvidence("A-02", utterances).status, "verified");
  assert.equal(checkEvidence("A-01", utterances).status, "moderator");
  assert.equal(checkEvidence("Z-99", utterances).status, "not_found");
  assert.equal(checkEvidence("a-02", utterances).status, "not_found");
  assert.equal(checkEvidence("A-02 ", utterances).status, "not_found");
});

test("근거를 말한 참가자: 인정된 발언의 라벨만, 중복 없이 글자 순", () => {
  const u = (id, role = "participant") => ({ id, label: id.split("-")[0], seq: 1, role, text: "글" });
  const all = [u("C-01"), u("A-02"), u("A-04"), u("H-01", "moderator")];
  const evidence = ["C-01", "A-02", "A-04", "H-01", "Z-99"].map((id) => checkEvidence(id, all));
  assert.deepEqual(participantsOf(evidence), ["A", "C"]); // 진행자 번호(H-01)와 없는 번호(Z-99)는 세지 않는다
  assert.deepEqual(participantsOf([]), []);
});
