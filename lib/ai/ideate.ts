import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ChatOpenAI } from "@langchain/openai";
import type { z } from "zod";
import { promptVersion } from "@/lib/cluster";
import { CONCEPT_FORMAT, IDEATION_FORMAT, TAGS, assemble, isIdeation, knowLines, offerIdeas, themeLines, toConcepts, toIdeation, withStars, type Ideation } from "@/lib/ideas";
import { THEME_LABEL, rankInsights, type Bodies } from "@/lib/results";
import { mocking } from "./cluster";
import type { Input } from "./generate";

// 아이디어·컨셉 단계. AI 호출이 두 번이다: ① 양(기회영역 → HMW → 아이디어) ② 컨셉 3개.
// mode "all": 둘 다 하고, 컨셉 재료는 AI가 임시로 고른다(초안). mode "concepts": 사람이 ★를 준 아이디어와 메모로 컨셉만 다시 만든다.
// 전사본은 보내지 않는다: 아이디어는 발언을 인용하지 않고 바탕이 된 테마를 가리킨다.

export const CONCEPT_PROMPT = { file: "컨셉.md", version: "v1" };

async function prompt(file: string, version: string) {
  const p = promptVersion(await fs.readFile(path.join(process.cwd(), "prompts", file), "utf8"), version);
  if (!p) throw new Error(`prompts/${file}에서 프롬프트 버전(## ${version})과 코드 블록을 찾지 못했습니다.`);
  return p.text;
}

async function ask<T extends z.ZodType>(config: { apiKey: string; model: string }, schema: T, name: string, system: string, human: string) {
  const llm = new ChatOpenAI({ apiKey: config.apiKey, model: config.model, timeout: 120_000, maxRetries: 1 });
  const { raw, parsed } = await llm.withStructuredOutput(schema, { name, method: "jsonSchema", strict: true, includeRaw: true }).invoke([
    ["system", system],
    ["human", human],
  ]);
  const usage = "usage_metadata" in raw ? (raw.usage_metadata as { input_tokens?: number; output_tokens?: number } | undefined) : undefined;
  return { output: (parsed ?? null) as unknown, input: usage?.input_tokens ?? 0, output_tokens: usage?.output_tokens ?? 0 };
}

const tag = (name: string, body: string) => (body ? `\n\n<${name}>\n${body}\n</${name}>` : "");

// ideationText: 아이디어 프롬프트(버전은 lib/results.ts의 PROMPT.features). existing: 지금 저장된 결과(해석을 이어받고, 컨셉만 다시 만들 때의 재료).
// 돌려주는 output은 저장할 모양(Ideation)이거나, 형식이 틀리면 null이다.
export async function generateFeatures(config: { apiKey: string; model: string }, ideationText: string, { purpose, transcripts, results }: Input, mode: "all" | "concepts", existing: unknown) {
  const utterances = transcripts.flatMap((t) => t.utterances);
  const ranked = rankInsights((results.insights?.body as Bodies["insights"] | undefined)?.items ?? [], utterances);
  // 아이디어의 재료는 불편·니즈 테마다. 장점 테마는 지켜야 할 것이라 풀 문제로 보내지 않는다. 종류가 없는 예전 결과면 전부 보낸다.
  const typed = ranked.filter((r) => r.item.type && r.item.type !== "strength");
  const themes = (typed.length ? typed : ranked).map((r) => ({ item: r.item, participants: r.evidence.participants.length }));
  const items = themes.map((t) => t.item);
  const themeText = themeLines(themes, (type) => (type ? `[${THEME_LABEL[type as keyof typeof THEME_LABEL]}] ` : ""));
  const personas = ((results.persona_goal?.body as Bodies["persona_goal"] | undefined)?.items ?? []).map((p) => `- ${p.name}: ${p.summary}`).join("\n");
  const old = isIdeation(existing) ? existing : null;
  const tokens = { input: 0, output: 0 };
  const add = (r: { input: number; output_tokens: number }) => ((tokens.input += r.input), (tokens.output += r.output_tokens));
  const done = (output: Ideation | null) => ({ output, inputTokens: mocking() ? null : tokens.input, outputTokens: mocking() ? null : tokens.output });

  let base: { areas: Ideation["areas"]; ideas: Ideation["ideas"] };
  if (mode === "concepts") {
    if (!old) return done(null);
    base = { areas: old.areas, ideas: withStars(old).ideas }; // pick = 사람이 준 ★
  } else {
    let raw: unknown;
    if (mocking()) raw = mockIdeation(items.length);
    else {
      const r = await ask(config, IDEATION_FORMAT, "ideation", ideationText, (tag("리서치 목적", purpose) + tag("테마", themeText) + tag("페르소나", personas)).trim());
      add(r);
      raw = r.output;
    }
    const made = toIdeation(raw, items);
    if (!made) return done(null);
    // 사람이 쓴 해석(I know this)은 같은 테마에 이어 붙인다. AI는 이 칸을 채우지 않는다.
    const know = new Map((old?.areas ?? []).filter((a) => a.know).map((a) => [a.theme, a.know]));
    base = { areas: made.areas.map((a) => ({ ...a, know: know.get(a.theme) ?? "" })), ideas: made.ideas };
  }

  const { text, offered } = offerIdeas(base, mode === "concepts");
  if (offered.length === 0) return done(null);
  let raw: unknown;
  if (mocking()) raw = mockConcepts(offered.length, items.length);
  else {
    const r = await ask(config, CONCEPT_FORMAT, "concepts", await prompt(CONCEPT_PROMPT.file, CONCEPT_PROMPT.version), (tag("리서치 목적", purpose) + tag("테마", themeText) + tag("아이디어", text) + tag("디자이너의 해석", knowLines(base.areas))).trim());
    add(r);
    raw = r.output;
  }
  const concepts = toConcepts(raw, offered, items);
  return done(concepts ? assemble(base, concepts, mode === "all") : null);
}

// MOCK_AI=1일 때의 가짜 응답. 화면 모양을 보려는 것이다.
function mockIdeation(themeCount: number) {
  const scopes = ["fit", "wide", "narrow"] as const;
  return {
    areas: Array.from({ length: Math.min(3, Math.max(1, themeCount)) }, (_, a) => ({
      theme: a + 1,
      opportunity: `(가짜) ${a + 1}번 테마에서 디자인이 개입할 수 있는 자리`,
      hmw: `(가짜) 어떻게 하면 ${a + 1}번 테마의 문제를 줄일 수 있을까?`,
      scope: scopes[a % 3],
      // 태그마다 2개씩 + 같은 글 하나(합쳐져야 한다)
      ideas: [...TAGS.flatMap((t, k) => [0, 1].map((n) => ({ text: `(가짜) ${a + 1}-${k * 2 + n + 1}번 아이디어`, tag: t }))), { text: `(가짜) ${a + 1}-1번 아이디어`, tag: TAGS[0] }],
    })),
  };
}
function mockConcepts(ideaCount: number, themeCount: number) {
  const n = (k: number) => ((k - 1) % ideaCount) + 1;
  return {
    concepts: ["(가짜) 지금 꼭 필요한 것", "(가짜) 한 걸음 더", "(가짜) 멀리 보는 것"].map((name, i) => ({
      name,
      summary: "가짜 응답이에요. 누구의 어떤 문제를 어떻게 푸는지 한 줄로 써요.",
      features: [`(가짜) ${i + 1}번 컨셉의 핵심 기능 1`, `(가짜) ${i + 1}번 컨셉의 핵심 기능 2`],
      idea_numbers: [n(i * 3 + 1), n(i * 3 + 2), 999],
      theme_numbers: [Math.min(i + 1, Math.max(1, themeCount))],
    })),
  };
}
