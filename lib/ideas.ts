// 아이디어·컨셉 단계의 규칙(순수 함수). 강의 흐름: 테마 → 인사이트(I saw this + I know this) → 기회영역 → HMW → 아이디어(양 → 도발 → 선별) → 컨셉 3개.
// AI는 "양"(기회영역, HMW, 아이디어)과 컨셉 초안을 맡고, "선별"(투표, 컨셉에 넣기)은 사람이 한다. AI가 투표를 미리 채우지 않는다.
// 결과는 project_results의 features 한 행(body) 안에 담는다(DB를 바꾸지 않는다). 아이디어에는 근거 인용 대신 바탕이 된 테마를 표시한다.
import { z } from "zod";
import type { FeatureItem, InsightItem } from "./results.ts";

export type Scope = "wide" | "fit" | "narrow";
export const SCOPES: Scope[] = ["wide", "fit", "narrow"];
export const SCOPE_LABEL: Record<Scope, string> = { wide: "너무 넓음", fit: "알맞음", narrow: "너무 좁음" };

// 도발 태그: 아이디어를 밀어 본 방법. 연산(더하기·빼기·합치기), 역발상, 과장, 입장 변경.
export type Tag = "scamper" | "reverse" | "exaggerate" | "shift";
export const TAGS: Tag[] = ["scamper", "reverse", "exaggerate", "shift"];
export const TAG_LABEL: Record<Tag, string> = { scamper: "연산", reverse: "역발상", exaggerate: "과장", shift: "입장 변경" };

// 셀프 투표 4칸. 사람만 누른다. ""는 아직 누르지 않음.
export type Vote = "o" | "t" | "x" | "";
export const VOTES: Vote[] = ["", "o", "t", "x"];
export const VOTE_MARK: Record<Vote, string> = { "": "–", o: "○", t: "△", x: "×" };
export const CRITERIA = ["사용자 가치", "비즈니스 가치", "현 시스템과의 조화", "혁신 잠재력"] as const;
export const SIZE_LABEL = ["현재 + 필수", "그 사이", "미래 + 있으면 좋음"] as const;

export type Area = { theme: string; opportunity: string; hmw: string; scope: Scope; know: string }; // theme: 바탕이 된 테마의 이름. know: "I know this"(사람만 쓴다)
export type Idea = { text: string; tag: Tag; area: number; pick: boolean; votes: Vote[]; mine: boolean }; // area: 속한 HMW의 순번. mine: 사람이 직접 추가
export type Concept = { name: string; summary: string; features: string[]; ideas: number[]; themes: string[] };
// mvp·nice는 예전 화면과 맞추려고 남긴다: mvp는 컨셉 ①의 핵심 기능이다.
export type Ideation = { areas: Area[]; ideas: Idea[]; concepts: Concept[]; draft: boolean; mvp: FeatureItem[]; nice: FeatureItem[] };
// 예전 구조(MVP·하면 좋은 기능만 있음)인지. 그렇다면 화면은 "다시 만들기 필요"를 보여 준다.
export const isIdeation = (body: unknown): body is Ideation => !!body && typeof body === "object" && Array.isArray((body as Ideation).areas) && Array.isArray((body as Ideation).concepts);

// ───────────── AI에게 요구하는 응답 형식 ─────────────
// 1) 양: 테마(번호)마다 기회영역 한 줄, HMW 한 문장과 범위, 아이디어 10개 안팎(도발 태그 하나씩)
export const IDEATION_FORMAT = z.object({
  areas: z
    .array(
      z.object({
        theme: z.number().int(),
        opportunity: z.string(),
        hmw: z.string(),
        scope: z.enum(["wide", "fit", "narrow"]),
        ideas: z.array(z.object({ text: z.string(), tag: z.enum(["scamper", "reverse", "exaggerate", "shift"]) })).max(14),
      }),
    )
    .max(8),
});
// 2) 컨셉 3개: 크기가 다른 세 개(① 현재 + 필수 ② 그 사이 ③ 미래 + 있으면 좋음). 아이디어와 테마는 번호로 가리킨다.
export const CONCEPT_FORMAT = z.object({
  concepts: z.array(z.object({ name: z.string(), summary: z.string(), features: z.array(z.string()), idea_numbers: z.array(z.number().int()), theme_numbers: z.array(z.number().int()) })).max(3),
});

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const blank = (): Vote[] => ["", "", "", ""];

// 받은 "양"을 저장할 모양으로. themes는 AI에 번호를 붙여 보낸 테마(1부터). 없는 테마 번호를 가리키는 영역, 글이 빈 것은 버린다.
// 한 테마에는 영역 하나만 받는다. 아이디어는 글이 같은 것을 합친다. 투표와 "컨셉에 넣기"는 모두 비워 둔다(사람이 한다).
export function toIdeation(raw: unknown, themes: InsightItem[]): { areas: Area[]; ideas: Idea[] } | null {
  const parsed = IDEATION_FORMAT.safeParse(raw);
  if (!parsed.success) return null;
  const areas: Area[] = [];
  const ideas: Idea[] = [];
  const used = new Set<number>();
  for (const a of parsed.data.areas) {
    const theme = themes[a.theme - 1];
    const [opportunity, hmw] = [txt(a.opportunity, 200), txt(a.hmw, 200)];
    if (!theme || used.has(a.theme) || !opportunity || !hmw) continue;
    used.add(a.theme);
    const seen = new Set<string>();
    const mine = a.ideas.map((i) => ({ text: txt(i.text, 60), tag: i.tag })).filter((i) => i.text && !seen.has(i.text) && !!seen.add(i.text));
    if (mine.length === 0) continue;
    for (const i of mine) ideas.push({ ...i, area: areas.length, pick: false, votes: blank(), mine: false });
    areas.push({ theme: theme.title, opportunity, hmw, scope: a.scope, know: "" });
  }
  return areas.length ? { areas, ideas } : null;
}

// 받은 컨셉을 저장할 모양으로. 정확히 3개가 와야 한다(크기 순서 ①②③). 아이디어 번호는 offered(AI에 보낸 아이디어의 원래 순번 목록)에서의 번호다.
export function toConcepts(raw: unknown, offered: number[], themes: InsightItem[]): Concept[] | null {
  const parsed = CONCEPT_FORMAT.safeParse(raw);
  if (!parsed.success || parsed.data.concepts.length !== 3) return null;
  const concepts = parsed.data.concepts.map((c) => ({
    name: txt(c.name, 60),
    summary: txt(c.summary, 300),
    features: c.features.map((f) => txt(f, 120)).filter(Boolean).slice(0, 3),
    ideas: [...new Set(c.idea_numbers.map((n) => offered[n - 1]).filter((n): n is number => n !== undefined))],
    themes: [...new Set(c.theme_numbers.map((n) => themes[n - 1]?.title).filter((t): t is string => !!t))],
  }));
  return concepts.every((c) => c.name && c.features.length > 0) ? concepts : null;
}

// MVP 추천 기능 = 컨셉 ①(현재 + 필수)의 핵심 기능. 홈과 결론이 이것을 쓴다.
export const mvpOf = (concepts: Concept[]): FeatureItem[] => (concepts[0]?.features ?? []).map((title) => ({ title, reason: `컨셉 ① ${concepts[0].name}의 핵심 기능`, ids: [] }));

// 자동 정리: AI가 컨셉에 쓴 아이디어를 "컨셉에 넣기"로 임시 표시한다(draft). 사람이 투표한 뒤 다시 만들면 draft가 풀린다.
export function assemble(base: { areas: Area[]; ideas: Idea[] }, concepts: Concept[], draft: boolean): Ideation {
  const usedIdeas = new Set(concepts.flatMap((c) => c.ideas));
  const ideas = draft ? base.ideas.map((idea, i) => ({ ...idea, pick: usedIdeas.has(i) })) : base.ideas;
  return { areas: base.areas, ideas, concepts, draft, mvp: mvpOf(concepts), nice: [] };
}

// ○의 수(정렬용). 투표에서 ○가 많은 아이디어를 위로 올려 고르기 쉽게 한다. 같으면 △가 적은… 까지는 보지 않고 원래 순서를 지킨다.
export const circles = (idea: Idea) => idea.votes.filter((v) => v === "o").length;
export function sortedIdeas(ideas: Idea[], area: number): { idea: Idea; index: number }[] {
  return ideas
    .map((idea, index) => ({ idea, index }))
    .filter((x) => x.idea.area === area)
    .sort((a, b) => circles(b.idea) - circles(a.idea) || a.index - b.index);
}

// ───────────── 사람이 하는 것: 정해진 값만 받는다 ─────────────
export type Patch =
  | { type: "scope"; index: number; value: Scope }
  | { type: "vote"; index: number; slot: number; value: Vote }
  | { type: "pick"; index: number; value: boolean }
  | { type: "know"; index: number; value: string }
  | { type: "add"; area: number; text: string; tag: Tag };

// 화면이 보낸 변경 하나를 적용한다. 값이 정해진 범위를 벗어나거나 없는 순번이면 null(아무것도 바꾸지 않는다).
export function applyPatch(body: Ideation, patch: unknown): Ideation | null {
  if (!patch || typeof patch !== "object") return null;
  const p = patch as Record<string, unknown>;
  const at = <T>(list: T[], i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < list.length;
  if (p.type === "scope" && at(body.areas, p.index) && (SCOPES as unknown[]).includes(p.value))
    return { ...body, areas: body.areas.map((a, i) => (i === p.index ? { ...a, scope: p.value as Scope } : a)) };
  if (p.type === "know" && at(body.areas, p.index) && typeof p.value === "string")
    return { ...body, areas: body.areas.map((a, i) => (i === p.index ? { ...a, know: (p.value as string).trim().slice(0, 500) } : a)) };
  if (p.type === "vote" && at(body.ideas, p.index) && Number.isInteger(p.slot) && (p.slot as number) >= 0 && (p.slot as number) < 4 && (VOTES as unknown[]).includes(p.value))
    return { ...body, ideas: body.ideas.map((x, i) => (i === p.index ? { ...x, votes: x.votes.map((v, s) => (s === p.slot ? (p.value as Vote) : v)) } : x)) };
  if (p.type === "pick" && at(body.ideas, p.index) && typeof p.value === "boolean") return { ...body, ideas: body.ideas.map((x, i) => (i === p.index ? { ...x, pick: p.value as boolean } : x)) };
  if (p.type === "add" && at(body.areas, p.area) && (TAGS as unknown[]).includes(p.tag)) {
    const text = txt(p.text, 60);
    if (!text || body.ideas.length >= 200) return null;
    return { ...body, ideas: [...body.ideas, { text, tag: p.tag as Tag, area: p.area as number, pick: false, votes: blank(), mine: true }] };
  }
  return null;
}

// ───────────── AI에 보내는 자료 ─────────────
// 테마 목록(번호, 종류, 이름, 정의, 참가자 수). participants는 원문 대조를 통과한 참가자 수다.
export const themeLines = (themes: { item: InsightItem; participants: number }[], label: (type?: string) => string) =>
  themes.map((t, i) => `${i + 1}. ${label(t.item.type)}${t.item.title} — ${t.item.summary} (참가자 ${t.participants}명)`).join("\n");

// 컨셉을 만들 때 보내는 아이디어 목록과, 그 번호가 원래 몇 번째 아이디어인지(offered).
// onlyPicked면 사람이 "컨셉에 넣기"로 고른 것만 보낸다. 투표 결과(○△×)도 함께 적는다.
export function offerIdeas(body: { areas: Area[]; ideas: Idea[] }, onlyPicked: boolean): { text: string; offered: number[] } {
  const offered = body.ideas.map((_, i) => i).filter((i) => !onlyPicked || body.ideas[i].pick);
  const text = offered
    .map((i, n) => {
      const idea = body.ideas[i];
      const votes = idea.votes.some(Boolean) ? ` / 투표 ${idea.votes.map((v, s) => `${CRITERIA[s]} ${VOTE_MARK[v]}`).join(", ")}` : "";
      return `${n + 1}. [${TAG_LABEL[idea.tag]}] ${idea.text} (HMW: ${body.areas[idea.area]?.hmw ?? ""})${votes}`;
    })
    .join("\n");
  return { text, offered };
}
// "I know this": 디자이너가 직접 쓴 해석. 쓴 것만 보낸다.
export const knowLines = (areas: Area[]) => areas.filter((a) => a.know).map((a) => `- ${a.theme}: ${a.know}`).join("\n");
