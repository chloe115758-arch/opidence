// 주제 분류에서 AI 호출과 무관한 부분: 보낼 글 만들기, 받은 응답의 형식 검사, 프롬프트 파일 읽기.
// OpenAI를 부르는 코드는 lib/ai/cluster.ts에 따로 둔다(서버 전용).
import { z } from "zod";
import type { Transcript } from "./types";

export const MAX_CLUSTERS = 8;

// AI에게 요구하는 응답 형식. 인용 문장을 담을 자리가 없다: 발언 ID만 받는다.
// OpenAI의 형식 강제(strict)는 문자열 길이 제한을 지원하지 않아, 여기에는 구조와 "최대 8개"만 넣는다.
export const responseFormat = z.object({
  clusters: z
    .array(
      z.object({
        title: z.string(),
        summary: z.string(),
        utterance_ids: z.array(z.string()),
      }),
    )
    .max(MAX_CLUSTERS),
});

// 받은 뒤 서버가 다시 하는 검사. 길이 제한은 DB 제약(제목 200자, ID 100자)과 맞춘다.
const accepted = z.strictObject({
  clusters: z
    .array(
      z.strictObject({
        title: z.string().trim().min(1).max(200),
        summary: z.string().trim().max(500),
        utterance_ids: z.array(z.string().max(100)).max(30),
      }),
    )
    .max(MAX_CLUSTERS),
});

export type Cluster = { title: string; summary: string; utterance_ids: string[] };

// 형식이 맞으면 묶음 목록, 틀리면 null. 틀린 응답은 고쳐 쓰지 않고 통째로 버린다.
export function parseClusters(raw: unknown): Cluster[] | null {
  const result = accepted.safeParse(raw);
  if (!result.success) return null;
  // 한 묶음 안에서 같은 ID가 두 번 오면 하나로 합친다. ID 문자열 자체는 고치지 않는다.
  return result.data.clusters.map((c) => ({ ...c, utterance_ids: [...new Set(c.utterance_ids)] }));
}

// 전사본 파일과 같은 줄 형식으로 보낸다. 진행자 발언도 맥락으로 함께 보낸다.
export function formatTranscripts(transcripts: Transcript[]): string {
  const body = transcripts
    .map((t) =>
      [
        `[참가자 ${t.label}${t.meta ? ` | ${t.meta}` : ""}]`,
        ...t.utterances.map((u) => `${u.id} ${u.role === "moderator" ? "진행자" : `참가자 ${u.label}`}: ${u.text}`),
      ].join("\n"),
    )
    .join("\n\n");
  return `<전사본>\n${body}\n</전사본>`;
}

// prompts/묶음.md에서 가장 아래 버전(## vN)의 코드 블록을 꺼낸다.
export function latestPrompt(markdown: string): { version: string; text: string } | null {
  const sections = markdown.split(/^## (v\d+(?:\.\d+)?)[ \t]*$/m); // [머리말, "v1", 본문, "v2", 본문, …]
  if (sections.length < 3) return null;
  const version = sections[sections.length - 2];
  const text = /```[^\n]*\n([\s\S]*?)\n```/.exec(sections[sections.length - 1])?.[1].trim();
  return text ? { version, text } : null;
}

// ───────────── 리서치 질문 (프롬프트 v2) ─────────────
// 질문을 적으면 질문마다 답·지지·반대·섞인 말을 받고, 질문 밖의 발견을 따로 받는다. 근거 규칙은 그대로다: AI는 발언 ID만 돌려주고 코드가 원문과 대조한다.

export const MAX_QUESTIONS = 3;
export const MAX_QUESTION = 200; // 글자 수. 검색 · 찾기의 질문 한도와 같다
export const MAX_DISCOVERIES = 5;
export const WEAK_MAX = 2; // 인정된 지지 발언이 이 수 이하이면 "근거가 약해요"
export const MIN_DISCOVERY_PARTICIPANTS = 2; // 이 수 이상의 참가자가 말한 발견을 기본으로 보여 준다. 그보다 적으면 접어서 보여 준다

// 화면이 보낸 질문을 믿지 않고 서버가 다시 검사한다. 빈 칸은 버리고 남은 질문을 쓴다. 질문이 없으면 questions가 빈 배열이다(묶음 모드).
// 오류 문구의 번호는 사용자가 입력한 칸의 번호다.
export function cleanQuestions(raw: unknown): { ok: true; questions: string[] } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true, questions: [] };
  if (!Array.isArray(raw) || raw.some((q) => typeof q !== "string")) return { ok: false, message: "질문을 읽지 못했어요. 화면을 새로 고치고 다시 시도해 주세요." };
  const filled = raw.map((q: string, i) => ({ q: q.trim(), n: i + 1 })).filter((x) => x.q);
  if (filled.length > MAX_QUESTIONS) return { ok: false, message: `질문은 ${MAX_QUESTIONS}개까지 쓸 수 있어요.` };
  const tooLong = filled.find((x) => x.q.length > MAX_QUESTION);
  if (tooLong) return { ok: false, message: `${tooLong.n}번째 질문은 ${MAX_QUESTION}자까지 쓸 수 있어요. 지금은 ${tooLong.q.length}자예요.` };
  return { ok: true, questions: filled.map((x) => x.q) };
}

// 전사본 뒤에 붙여 보내는 질문 목록. 번호는 응답의 q와 짝이다.
export function formatQuestions(questions: string[]): string {
  return `<질문>\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n</질문>`;
}

// AI에게 요구하는 응답 형식. 인용 문장을 담을 자리가 없다: 발언 ID만 받는다.
export const answerFormat = z.object({
  answers: z
    .array(
      z.object({
        q: z.number().int(),
        answer: z.string(),
        support_ids: z.array(z.string()),
        counter_ids: z.array(z.string()),
        mixed_ids: z.array(z.string()),
      }),
    )
    .max(MAX_QUESTIONS),
  discoveries: z.array(z.object({ title: z.string(), summary: z.string(), utterance_ids: z.array(z.string()) })).max(MAX_DISCOVERIES),
});

const ids = z.array(z.string().max(100)).max(30);
const acceptedAnswers = z.strictObject({
  answers: z
    .array(z.strictObject({ q: z.number().int().min(1).max(MAX_QUESTIONS), answer: z.string().trim().min(1).max(500), support_ids: ids, counter_ids: ids, mixed_ids: ids }))
    .max(MAX_QUESTIONS),
  discoveries: z
    .array(z.strictObject({ title: z.string().trim().min(1).max(200), summary: z.string().trim().max(500), utterance_ids: ids }))
    .max(MAX_DISCOVERIES),
});

export type Stances = { support: string[]; counter: string[]; mixed: string[] };
export type Answer = { q: number; answer: string } & Stances;
export type Discovery = Cluster;

// 한 질문의 세 목록을 정리한다(ID 문자열 자체는 고치지 않는다).
// 같은 목록의 중복은 합친다. 섞인 말에 있는 ID는 지지·반대에서 빼고, 지지와 반대 양쪽에 온 ID는 섞인 말로 옮긴다(한쪽 편을 들지 않는다).
export function splitStances({ support, counter, mixed }: Stances): Stances {
  const uniq = (list: string[]) => [...new Set(list)];
  const [s, c, m] = [uniq(support), uniq(counter), uniq(mixed)];
  const both = s.filter((id) => c.includes(id));
  const mixedAll = uniq([...m, ...both]);
  return { support: s.filter((id) => !mixedAll.includes(id)), counter: c.filter((id) => !mixedAll.includes(id)), mixed: mixedAll };
}

// 형식이 맞으면 질문 순서로 정리한 답과 발견, 틀리면 null. 질문 번호는 1..n이 한 번씩 있어야 한다. 틀린 응답은 고쳐 쓰지 않고 통째로 버린다.
export function parseAnswers(raw: unknown, questionCount: number): { answers: Answer[]; discoveries: Discovery[] } | null {
  const result = acceptedAnswers.safeParse(raw);
  if (!result.success) return null;
  const { answers, discoveries } = result.data;
  const numbers = answers.map((a) => a.q).sort((x, y) => x - y);
  if (answers.length !== questionCount || numbers.some((q, i) => q !== i + 1)) return null;
  return {
    answers: answers
      .map((a) => ({ q: a.q, answer: a.answer, ...splitStances({ support: a.support_ids, counter: a.counter_ids, mixed: a.mixed_ids }) }))
      .sort((x, y) => x.q - y.q),
    discoveries: discoveries.map((d) => ({ ...d, utterance_ids: [...new Set(d.utterance_ids)] })),
  };
}

// 인정된(원문과 일치한) 지지 발언 수로 근거의 정도를 나눈다. none이면 AI가 쓴 요약을 접어 둔다. weak이면 "근거가 약해요"를 붙인다.
export const evidenceLevel = (verifiedSupport: number): "none" | "weak" | "ok" => (verifiedSupport === 0 ? "none" : verifiedSupport <= WEAK_MAX ? "weak" : "ok");

// 질문 밖의 발견을 말한 참가자 수로 나눈다. many는 기본으로 보여 주고, single은 "한 명만 말한 이야기"로 접고, none(인정된 근거 없음)은 저장하지 않는다.
export const discoveryGroup = (participants: number): "many" | "single" | "none" =>
  participants >= MIN_DISCOVERY_PARTICIPANTS ? "many" : participants === 1 ? "single" : "none";

// prompts/묶음.md처럼 여러 버전이 함께 쓰이는 파일에서 정해 준 버전(## vN, 작게 고친 것은 ## vN.M)의 코드 블록을 꺼낸다.
export function promptVersion(markdown: string, version: string): { version: string; text: string } | null {
  const sections = markdown.split(/^## (v\d+(?:\.\d+)?)[ \t]*$/m);
  for (let i = 1; i < sections.length; i += 2) {
    if (sections[i] !== version) continue;
    const text = /```[^\n]*\n([\s\S]*?)\n```/.exec(sections[i + 1])?.[1].trim();
    return text ? { version, text } : null;
  }
  return null;
}
