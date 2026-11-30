// v2의 결과(묶음·가설 판정·페르소나·기능·결론)를 다루는 규칙. AI 호출과 DB를 모르는 순수 함수라 화면·서버·테스트가 함께 쓴다.
// 결과는 project_results 표에 종류(kind)마다 1행, body(JSON)로 담긴다. body에는 인용 문장이 없고 발언 번호만 있다.
import { z } from "zod";
import { splitStances } from "./cluster.ts";
import { checkEvidence, participantsOf, type Checked } from "./evidence.ts";
import type { Utterance } from "./types";

// [정리 시작]이 실행하는 순서다. 가설 판정은 가설이 있을 때만 한다.
export const KINDS = ["insights", "hypotheses", "persona_goal", "features", "conclusion"] as const;
// [정리 시작]에 들어가지 않고 그 화면에서 따로 만드는 결과(페르소나의 다른 두 방법).
export const EXTRA_KINDS = ["persona_behavior", "persona_jtbd"] as const;
export type Kind = (typeof KINDS)[number] | (typeof EXTRA_KINDS)[number];
export const isKind = (v: unknown): v is Kind => ([...KINDS, ...EXTRA_KINDS] as unknown[]).includes(v);
export const KIND_LABEL: Record<Kind, string> = {
  insights: "인사이트", hypotheses: "가설 판정", persona_goal: "페르소나", features: "아이디어·컨셉", conclusion: "결론",
  persona_behavior: "행동 아키타입", persona_jtbd: "JTBD",
};
// 문장에 넣을 때 쓰는 "~을/를" 붙인 이름
export const KIND_OBJECT: Record<Kind, string> = {
  insights: "인사이트를", hypotheses: "가설 판정을", persona_goal: "페르소나를", features: "아이디어·컨셉을", conclusion: "결론을",
  persona_behavior: "행동 아키타입을", persona_jtbd: "JTBD를",
};
// 프롬프트 파일(prompts/)과 쓰는 버전. 고칠 때는 파일에 새 버전을 더하고 여기 숫자를 바꾼다.
// JTBD 스토리보드: 잡 하나에 4컷. 컷의 순서는 고정이고, 그림은 AI가 그리지 않고 아래 장면 이름 중 하나를 고른다(그림은 components/scenes.ts).
export const CUT_LABELS = ["상황", "하고 싶은 일", "지금 걸리는 것", "바라는 결과"] as const;
export const SCENES = ["hurry", "phone", "search", "wait", "confused", "blocked", "missing", "pay", "move", "talk", "done", "relax", "compare", "record"] as const;
export type Scene = (typeof SCENES)[number];
export type Cut = { text: string; scene: Scene; ids: string[] };

export const PROMPT: Record<Kind, { file: string; version: string }> = {
  insights: { file: "묶음.md", version: "v3.2" },
  hypotheses: { file: "가설.md", version: "v1" },
  persona_goal: { file: "페르소나.md", version: "v1" },
  features: { file: "아이디어.md", version: "v1" }, // 아이디어·컨셉 단계. 컨셉은 prompts/컨셉.md를 따로 읽는다(lib/ai/ideate.ts)
  conclusion: { file: "결론.md", version: "v3" },
  persona_behavior: { file: "페르소나-행동.md", version: "v2" },
  persona_jtbd: { file: "페르소나-JTBD.md", version: "v2" },
};

export type Verdict = "agree" | "disagree" | "unknown";
export const VERDICT_LABEL: Record<Verdict, string> = { agree: "일치", disagree: "불일치", unknown: "근거 부족" };
// 테마(예전 이름: 묶음). title은 테마 이름, summary는 테마 정의(포함·제외 기준), ids는 속한 코드들의 발언 번호를 합친 것.
// type은 테마의 종류(불편·니즈·장점). AI가 정하고 사람이 고칠 수 있다. 종류가 생기기 전에 만든 결과에는 없다.
export type ThemeType = "pain" | "need" | "strength";
export const THEME_TYPES: ThemeType[] = ["pain", "need", "strength"];
export const THEME_LABEL: Record<ThemeType, string> = { pain: "불편", need: "니즈", strength: "장점" };
export type InsightItem = { title: string; summary: string; ids: string[]; type?: ThemeType };
export type JtbdItem = InsightItem & { cuts?: Cut[] }; // cuts가 없으면 스토리보드가 생기기 전에 만든 결과다
// 코드(Thematic Analysis의 코드): 발언에 붙인 짧은 이름표. theme은 속한 테마의 순번(items의 인덱스), 어느 테마에도 없으면 -1.
export type CodeItem = { name: string; ids: string[]; theme: number };
export type HypothesisItem = { text: string; summary: string; support: string[]; counter: string[]; mixed: string[]; verdict?: Verdict };
export type PersonaItem = { name: string; summary: string; goals: string[]; pains: string[]; behaviors: string[]; ids: string[] };
export type FeatureItem = { title: string; reason: string; ids: string[] };
// 행동 아키타입: 인구 정보 없이 행동·니즈·목표·힘든 점으로 사람의 유형을 그린다.
// scales(행동의 정도 1~5)는 예전 "행동 변수" 결과에만 있다. 새로 만든 결과에는 needs·goals·pains가 있다.
export type BehaviorItem = { name: string; summary: string; behaviors: string[]; needs?: string[]; goals?: string[]; pains?: string[]; scales?: { label: string; level: number }[]; ids: string[] };
export type Bodies = {
  insights: { items: InsightItem[]; codes?: CodeItem[] }; // codes가 없으면 코드 단계가 생기기 전에 만든 결과다
  hypotheses: { items: HypothesisItem[] };
  persona_goal: { items: PersonaItem[] };
  features: { mvp: FeatureItem[]; nice: FeatureItem[] };
  conclusion: { problem: string; insights: string[]; proposals: string[]; limits: string[]; ids: string[]; strength?: string }; // strength: 지켜야 할 강점 한 줄(장점 테마가 없으면 빈 글)
  persona_behavior: { items: BehaviorItem[] };
  persona_jtbd: { items: JtbdItem[] }; // title: 상황, summary: 잡 스토리 한 문장, cuts: 스토리보드 4컷
};

// ───────────── AI에게 요구하는 응답 형식 (인용 문장을 담을 자리가 없다: 발언 번호만 받는다) ─────────────
const idList = z.array(z.string());
const strList = z.array(z.string());
export const FORMAT = {
  // 코드 → 테마 순서로 받는다. 코드에는 번호(c)를 붙이게 하고, 테마는 그 번호로 코드를 가리킨다.
  insights: z.object({
    codes: z.array(z.object({ c: z.number().int(), name: z.string(), utterance_ids: idList })).max(60),
    themes: z.array(z.object({ title: z.string(), type: z.enum(["pain", "need", "strength"]), definition: z.string(), code_numbers: z.array(z.number().int()) })).max(8),
  }),
  hypotheses: z.object({ results: z.array(z.object({ h: z.number().int(), summary: z.string(), support_ids: idList, counter_ids: idList, mixed_ids: idList })).max(3) }),
  persona_goal: z.object({ personas: z.array(z.object({ name: z.string(), summary: z.string(), goals: strList, pains: strList, behaviors: strList, utterance_ids: idList })).max(3) }),
  features: z.object({
    mvp: z.array(z.object({ title: z.string(), reason: z.string(), utterance_ids: idList })).max(3),
    nice: z.array(z.object({ title: z.string(), reason: z.string(), utterance_ids: idList })).max(5),
  }),
  conclusion: z.object({ problem: z.string(), insights: strList, proposals: strList, strength: z.string(), limits: strList, utterance_ids: idList }),
  persona_behavior: z.object({
    archetypes: z.array(z.object({ name: z.string(), summary: z.string(), behaviors: strList, needs: strList, goals: strList, pains: strList, utterance_ids: idList })).max(4),
  }),
  persona_jtbd: z.object({
    jobs: z.array(z.object({ situation: z.string(), story: z.string(), utterance_ids: idList, cuts: z.array(z.object({ text: z.string(), scene: z.enum(SCENES), utterance_ids: idList })) })).max(4),
  }),
} satisfies Record<Kind, z.ZodType>;

// ───────────── 받은 응답을 저장할 모양으로 (틀리면 null: 고쳐 쓰지 않고 버린다. 길이만 잘라 맞춘다) ─────────────
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 100))].slice(0, 30) : []);
const lines = (v: unknown, max = 6) => (Array.isArray(v) ? v.map((x) => txt(x, 300)).filter(Boolean).slice(0, max) : []);
const feature = (f: { title: unknown; reason: unknown; utterance_ids: unknown }): FeatureItem => ({ title: txt(f.title, 200), reason: txt(f.reason, 500), ids: ids(f.utterance_ids) });

// hypotheses: 프로젝트의 가설(순서대로). 가설 판정에서만 쓴다.
export function toBody<K extends Kind>(kind: K, raw: unknown, hypotheses: string[] = []): Bodies[K] | null {
  const parsed = FORMAT[kind].safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data as never;
  const done = (body: Bodies[Kind] | null) => body as Bodies[K] | null;
  if (kind === "insights") {
    const raw = d as z.infer<typeof FORMAT.insights>;
    // 코드: 이름과 발언 번호가 있는 것만. 같은 번호(c)가 두 번 오면 처음 것만 쓴다.
    const byNumber = new Map<number, CodeItem>();
    for (const c of raw.codes) {
      const code = { name: txt(c.name, 60), ids: ids(c.utterance_ids), theme: -1 };
      if (code.name && code.ids.length > 0 && !byNumber.has(c.c)) byNumber.set(c.c, code);
    }
    // 테마: 이름이 있고 살아 있는 코드를 하나라도 가진 것만. 한 코드는 처음 가리킨 테마 하나에만 속한다.
    const items: InsightItem[] = [];
    for (const t of raw.themes) {
      const title = txt(t.title, 200);
      const mine = [...new Set(t.code_numbers)].map((n) => byNumber.get(n)).filter((c): c is CodeItem => !!c && c.theme === -1);
      if (!title || mine.length === 0) continue;
      for (const c of mine) c.theme = items.length;
      items.push({ title, summary: txt(t.definition, 500), ids: [...new Set(mine.flatMap((c) => c.ids))].slice(0, 80), type: t.type });
    }
    return items.length ? done({ items, codes: [...byNumber.values()] }) : null;
  }
  if (kind === "hypotheses") {
    const results = (d as z.infer<typeof FORMAT.hypotheses>).results;
    const numbers = results.map((r) => r.h).sort((a, b) => a - b);
    if (results.length !== hypotheses.length || numbers.some((h, i) => h !== i + 1)) return null; // 가설마다 정확히 하나씩 와야 한다
    return done({
      items: hypotheses.map((text, i) => {
        const r = results.find((x) => x.h === i + 1)!;
        return { text, summary: txt(r.summary, 500), ...splitStances({ support: ids(r.support_ids), counter: ids(r.counter_ids), mixed: ids(r.mixed_ids) }) };
      }),
    });
  }
  if (kind === "persona_goal") {
    const items = (d as z.infer<typeof FORMAT.persona_goal>).personas
      .map((p) => ({ name: txt(p.name, 60), summary: txt(p.summary, 300), goals: lines(p.goals), pains: lines(p.pains), behaviors: lines(p.behaviors), ids: ids(p.utterance_ids) }))
      .filter((p) => p.name);
    return items.length ? done({ items }) : null;
  }
  if (kind === "features") {
    const f = d as z.infer<typeof FORMAT.features>;
    const mvp = f.mvp.map(feature).filter((x) => x.title);
    return mvp.length ? done({ mvp, nice: f.nice.map(feature).filter((x) => x.title) }) : null;
  }
  if (kind === "persona_behavior") {
    const items = (d as z.infer<typeof FORMAT.persona_behavior>).archetypes
      .map((p) => ({ name: txt(p.name, 60), summary: txt(p.summary, 300), behaviors: lines(p.behaviors), needs: lines(p.needs), goals: lines(p.goals), pains: lines(p.pains), ids: ids(p.utterance_ids) }))
      .filter((p) => p.name);
    return items.length ? done({ items }) : null;
  }
  if (kind === "persona_jtbd") {
    // 스토리보드는 정확히 4컷(상황 → 하고 싶은 일 → 지금 걸리는 것 → 바라는 결과)이고 글이 모두 있어야 받는다. 아니면 그 잡은 4컷 없이 문장만 남긴다.
    const items = (d as z.infer<typeof FORMAT.persona_jtbd>).jobs
      .map((j) => {
        const cuts = j.cuts.map((c) => ({ text: txt(c.text, 200), scene: c.scene, ids: ids(c.utterance_ids) }));
        const item: JtbdItem = { title: txt(j.situation, 200), summary: txt(j.story, 500), ids: ids(j.utterance_ids) };
        return cuts.length === CUT_LABELS.length && cuts.every((c) => c.text) ? { ...item, cuts } : item;
      })
      .filter((j) => j.title && j.summary);
    return items.length ? done({ items }) : null;
  }
  const c = d as z.infer<typeof FORMAT.conclusion>;
  const problem = txt(c.problem, 500);
  return problem ? done({ problem, insights: lines(c.insights), proposals: lines(c.proposals), limits: lines(c.limits), ids: ids(c.utterance_ids), strength: txt(c.strength, 300) }) : null;
}

// body에 든 발언 번호 전부(기록의 근거 일치율에 쓴다).
const ID_KEYS = new Set(["ids", "support", "counter", "mixed"]);
export function idsOf(body: unknown, key = ""): string[] {
  if (Array.isArray(body)) return ID_KEYS.has(key) ? body.filter((x): x is string => typeof x === "string") : body.flatMap((x) => idsOf(x, key));
  if (body && typeof body === "object") return Object.entries(body).flatMap(([k, v]) => idsOf(v, k));
  return [];
}

// ───────────── 근거: 번호를 원문과 대조한다(저장할 때와 화면에 그릴 때 모두) ─────────────
export type Evidence = { checked: Checked[]; verified: Extract<Checked, { status: "verified" }>[]; participants: string[]; dropped: number };
export function evidenceOf(idList: string[], utterances: Utterance[]): Evidence {
  const checked = idList.map((id) => checkEvidence(id, utterances));
  const verified = checked.filter((c): c is Extract<Checked, { status: "verified" }> => c.status === "verified");
  return { checked, verified, participants: participantsOf(checked), dropped: checked.length - verified.length };
}

// 코드와 테마에서, 원문 대조를 통과하지 못한 번호(없는 번호, 진행자 발언)를 저장하기 전에 뺀다. 번호가 하나도 안 남은 코드는 버린다.
// 테마의 번호는 남은 코드에서 다시 모은다. 코드가 없는 예전 구조는 그대로 돌려준다.
export function pruneInsights(body: Bodies["insights"], utterances: Utterance[]): Bodies["insights"] {
  if (!body.codes) return body;
  const ok = (list: string[]) => list.filter((id) => checkEvidence(id, utterances).status === "verified");
  const codes = body.codes.map((c) => ({ ...c, ids: ok(c.ids) })).filter((c) => c.ids.length > 0);
  return { items: body.items.map((item, i) => ({ ...item, ids: [...new Set(codes.filter((c) => c.theme === i).flatMap((c) => c.ids))].slice(0, 80) })), codes };
}

// 코드북: 코드마다 근거와 속한 테마 이름. 말한 참가자가 많은 순.
export function codebook(body: Bodies["insights"], utterances: Utterance[]) {
  return (body.codes ?? [])
    .map((code, index) => ({ code, index, theme: body.items[code.theme]?.title ?? null, evidence: evidenceOf(code.ids, utterances) }))
    .sort((a, b) => b.evidence.participants.length - a.evidence.participants.length || b.evidence.verified.length - a.evidence.verified.length || a.index - b.index);
}

// 가장 많이 나온 답변: 근거로 인정된 참가자 수가 많은 순, 같으면 인정된 발언이 많은 순, 그래도 같으면 AI가 준 순서.
export function rankInsights(items: InsightItem[], utterances: Utterance[]): { item: InsightItem; index: number; evidence: Evidence }[] {
  return items
    .map((item, index) => ({ item, index, evidence: evidenceOf(item.ids, utterances) }))
    .sort((a, b) => b.evidence.participants.length - a.evidence.participants.length || b.evidence.verified.length - a.evidence.verified.length || a.index - b.index);
}

// 가설 판정: 사람이 고친 값이 있으면 그 값. 없으면 원문 대조를 통과한 근거의 참가자 수로 정한다(AI가 정하지 않는다).
// 지지와 반대의 참가자 수 차이가 2명 이상이고 합쳐서 2명 이상일 때만 일치·불일치, 그 밖은 근거 부족이다(근소한 차이로 판정하지 않는다).
// 섞인 말은 어느 쪽에도 세지 않는다.
export function verdictOf(item: HypothesisItem, utterances: Utterance[]): { verdict: Verdict; support: Evidence; counter: Evidence; mixed: Evidence; byHand: boolean } {
  const [support, counter, mixed] = [item.support, item.counter, item.mixed].map((list) => evidenceOf(list, utterances));
  const [s, c] = [support.participants.length, counter.participants.length];
  const rule: Verdict = s + c < 2 || Math.abs(s - c) < 2 ? "unknown" : s > c ? "agree" : "disagree";
  return { verdict: item.verdict ?? rule, support, counter, mixed, byHand: item.verdict !== undefined };
}

// ───────────── 낡았는지(D-08, D-09): 만들 때 본 것(source)과 지금을 비교한다. 자동으로 다시 만들지 않고 표시만 한다 ─────────────
export type Source = { interviews?: string; hypotheses?: string; deps?: Partial<Record<Kind, string>> };
export type Stored = { body: unknown; edited: boolean; source: Source; updatedAt: string; hasPrevious?: boolean };
export type Results = Partial<Record<Kind, Stored>>;
// 앞 단계가 바뀌면(다시 만들거나 사람이 고치면) 뒤 단계가 낡는다. 인터뷰가 바뀌면 전부 낡는다.
export const DEPS: Record<Kind, Kind[]> = {
  insights: [], hypotheses: [], persona_goal: ["insights"], features: ["insights", "persona_goal"], conclusion: ["insights", "hypotheses", "features"],
  persona_behavior: ["insights"], persona_jtbd: ["insights"],
};
const USES_HYPOTHESES: Kind[] = ["hypotheses", "conclusion"];
export type Now = { interviews: string; hypotheses: string; results: Results };

export const interviewsMark = (list: { label: string; total: number }[]) => list.map((t) => `${t.label}:${t.total}`).join(",");
export const hypothesesMark = (texts: string[]) => texts.join("\n");

export function sourceFor(kind: Kind, now: Now): Source {
  return {
    interviews: now.interviews,
    ...(USES_HYPOTHESES.includes(kind) ? { hypotheses: now.hypotheses } : {}),
    deps: Object.fromEntries(DEPS[kind].map((k) => [k, now.results[k]?.updatedAt ?? ""])),
  };
}

export type Status = "missing" | "fresh" | "stale";
// reason: 왜 낡았는지. interviews(인터뷰가 바뀜), hypotheses(가설이 바뀜), upstream(앞 단계가 바뀜)
export function statusOf(kind: Kind, now: Now): { status: Status; reason?: "interviews" | "hypotheses" | "upstream" } {
  const stored = now.results[kind];
  if (!stored) return { status: "missing" };
  const want = sourceFor(kind, now);
  if (stored.source.interviews !== want.interviews) return { status: "stale", reason: "interviews" };
  if (want.hypotheses !== undefined && stored.source.hypotheses !== want.hypotheses) return { status: "stale", reason: "hypotheses" };
  if (DEPS[kind].some((k) => (stored.source.deps?.[k] ?? "") !== (want.deps?.[k] ?? ""))) return { status: "stale", reason: "upstream" };
  return { status: "fresh" };
}

// [정리 시작]이 돌 단계. 가설이 없으면 가설 판정을 건너뛴다. available은 지금 만들 수 있는 종류(아직 화면이 없는 단계는 뺀다).
export const stepsFor = (hasHypotheses: boolean, available: readonly Kind[] = KINDS): Kind[] => KINDS.filter((k) => available.includes(k) && (k !== "hypotheses" || hasHypotheses));

// 인터뷰가 어떻게 바뀌었나: 만들 때 본 목록(stored)과 지금(now)을 비교한다. added면 "새 인터뷰가 있어요", changed면 지웠거나 바뀐 것.
export function interviewsChange(stored: string | undefined, now: string): "same" | "added" | "changed" {
  if (stored === undefined || stored === now) return "same";
  const before = new Set(stored.split(",").filter(Boolean));
  const after = now.split(",").filter(Boolean);
  return [...before].every((x) => after.includes(x)) && after.length > before.size ? "added" : "changed";
}

// 가설 밖의 발견: 어느 가설의 근거(지지·반대·섞인 말)로도 쓰이지 않은 발언만으로 된 묶음. AI를 새로 부르지 않고 번호가 겹치는지만 본다.
// many는 여러 명이 말한 것, single은 한 명만 말한 이야기.
export function outsideHypotheses(items: InsightItem[], hypotheses: HypothesisItem[], utterances: Utterance[]) {
  const used = new Set(hypotheses.flatMap((h) => [...h.support, ...h.counter, ...h.mixed]));
  const outside = rankInsights(items, utterances).filter((r) => r.evidence.verified.length > 0 && r.evidence.verified.every((v) => !used.has(v.id)));
  return { many: outside.filter((r) => r.evidence.participants.length >= 2), single: outside.filter((r) => r.evidence.participants.length === 1) };
}

// ───────────── 사람이 고친 내용 받기: 글자만 받는다. 발언 번호와 가설 문장은 화면이 보낸 값을 쓰지 않는다 ─────────────
// 글로 고칠 수 없는 것: 발언 번호, 그리고 아이디어·컨셉에서 정해진 값으로만 바꾸는 것(범위·태그·바탕 테마·해석). 이것들은 전용 변경(lib/ideas.ts의 applyPatch)으로만 바뀐다.
const KEEP = new Set([...ID_KEYS, "scope", "tag", "theme", "themes", "know", "votes", "scene"]);
const REQUIRED = new Set(["title", "name", "problem", "text", "hmw", "opportunity"]); // 비우면 원래 값을 둔다
const VERDICTS: unknown[] = ["agree", "disagree", "unknown"];

export function mergeEdit(stored: unknown, sent: unknown, key = ""): unknown {
  if (KEEP.has(key)) return stored;
  if (key === "type") return (THEME_TYPES as unknown[]).includes(sent) ? sent : stored; // 테마 종류는 정해진 세 값만 받는다
  if (typeof stored === "string") {
    const next = txt(sent, 500);
    return typeof sent !== "string" || (!next && REQUIRED.has(key)) ? stored : next;
  }
  if (Array.isArray(stored)) {
    // 컨셉이 가리키는 아이디어 번호 목록은 고칠 수 없다(비어 있어도 글자 목록으로 보지 않는다).
    if (key === "ideas" && !stored.some((x) => x && typeof x === "object")) return stored;
    // 글자 목록(목표, 불편…)은 줄을 더하거나 뺄 수 있다. 항목 목록(묶음, 페르소나…)은 개수와 순서를 바꿀 수 없다.
    if (stored.every((x) => typeof x === "string")) return Array.isArray(sent) ? lines(sent, 8) : stored;
    return stored.map((x, i) => mergeEdit(x, Array.isArray(sent) ? sent[i] : undefined, key));
  }
  if (stored && typeof stored === "object") {
    const from = sent && typeof sent === "object" ? (sent as Record<string, unknown>) : {};
    const out: Record<string, unknown> = {};
    // 가설 판정의 text는 프로젝트의 가설 문장이라 여기서 고칠 수 없다(가설 고치기 화면에서만 바꾼다). 아이디어의 text는 고칠 수 있다.
    const locked = (k: string) => k === "text" && "support" in stored;
    for (const [k, v] of Object.entries(stored)) if (k !== "verdict") out[k] = locked(k) ? v : mergeEdit(v, from[k], k);
    // 가설 판정 값만 예외로 사람이 고를 수 있다. "auto"를 보내면 규칙으로 돌아간다.
    if ("support" in stored) {
      const verdict = "verdict" in from ? from.verdict : (stored as { verdict?: unknown }).verdict;
      if (VERDICTS.includes(verdict)) out.verdict = verdict;
    }
    return out;
  }
  return stored;
}

// 지금 만들 수 있는 단계. 화면이 생기는 대로 더한다([정리 시작]은 이 안에서만 돈다).
export const AVAILABLE: Kind[] = ["insights", "hypotheses", "persona_goal", "features", "conclusion"];

// ───────────── [정리 시작]의 순서와 걸리는 시간 ─────────────
// 서로의 결과를 재료로 쓰지 않는 단계는 한 묶음(stage)으로 동시에 돌린다. 재료 관계는 DEPS다.
// 지금은 묶기(인사이트)와 가설 판정만 함께 돈다: 둘 다 전사본만 본다. 페르소나는 인사이트를, 기능은 페르소나를, 결론은 기능을 재료로 써서 차례로 돈다.
// 한 단계의 결과는 혼자 돌 때와 같다(보내는 자료가 같다).
export function toStages(kinds: Kind[]): Kind[][] {
  const stages: Kind[][] = [];
  for (const kind of kinds) {
    const last = stages.at(-1);
    if (last && !DEPS[kind].some((d) => last.includes(d))) last.push(kind);
    else stages.push([kind]);
  }
  return stages;
}

// 단계마다 걸리는 시간(초)의 어림값. 2026-11-30에 샘플 8건으로 실제 호출을 한 번씩 재서 정했다(안내 문구용. 인터뷰가 많으면 더 걸린다).
export const SECONDS: Record<Kind, number> = { insights: 45, hypotheses: 20, persona_goal: 15, features: 45, conclusion: 12, persona_behavior: 20, persona_jtbd: 15 }; // features: 아이디어(양) + 컨셉 두 번의 호출
// 함께 도는 단계는 가장 긴 것만 센다.
export const estimateSeconds = (kinds: Kind[]) => toStages(kinds).reduce((sum, stage) => sum + Math.max(...stage.map((k) => SECONDS[k])), 0);
// "약 1분 30초"처럼 30초 단위로 올려 말한다.
export function aboutTime(seconds: number): string {
  const s = Math.max(30, Math.ceil(seconds / 30) * 30);
  return `약 ${s >= 60 ? `${Math.floor(s / 60)}분` : ""}${s % 60 ? `${s >= 60 ? " " : ""}${s % 60}초` : ""}`;
}
