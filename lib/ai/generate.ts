import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ChatOpenAI } from "@langchain/openai";
import { formatTranscripts, promptVersion } from "@/lib/cluster";
import { FORMAT, PROMPT, THEME_LABEL, VERDICT_LABEL, rankInsights, verdictOf, type Bodies, type Kind, type Results } from "@/lib/results";
import { SIZE_LABEL, isIdeation } from "@/lib/ideas";
import type { Transcript, Utterance } from "@/lib/types";
import { mocking } from "./cluster";

// 결과 하나(묶음·가설 판정·페르소나·기능·결론)를 만드는 AI 호출. 받은 것은 검사하지 않고 돌려준다: 형식 검사와 원문 대조는 부른 쪽에서 한다.
// 키와 모델 이름은 lib/ai/cluster.ts의 aiConfig()가 환경 변수에서 읽는다.

export async function loadPromptFor(kind: Kind) {
  const { file, version } = PROMPT[kind];
  const prompt = promptVersion(await fs.readFile(path.join(process.cwd(), "prompts", file), "utf8"), version);
  if (!prompt) throw new Error(`prompts/${file}에서 프롬프트 버전(## ${version})과 코드 블록을 찾지 못했습니다.`);
  return prompt;
}

export type Input = { purpose: string; hypotheses: string[]; transcripts: Transcript[]; results: Results };

const tag = (name: string, body: string) => (body ? `\n\n<${name}>\n${body}\n</${name}>` : "");
const body = <K extends Kind>(results: Results, kind: K) => results[kind]?.body as Bodies[K] | undefined;

// 지시문 뒤에 붙이는 자료. 앞 단계의 결과는 사람이 고친 내용 그대로 보낸다(AI가 도출 → 사람이 확인·수정 → 다음 단계가 그것을 쓴다).
export function buildInput(kind: Kind, { purpose, hypotheses, transcripts, results }: Input): string {
  const utterances = transcripts.flatMap((t) => t.utterances);
  const insights = rankInsights(body(results, "insights")?.items ?? [], utterances)
    // 줄 앞에 테마 종류를 붙인다(사람이 고친 종류 그대로). 기능과 결론 프롬프트가 이 표시를 본다.
    .map((r, i) => `${i + 1}. ${r.item.type ? `[${THEME_LABEL[r.item.type]}] ` : ""}${r.item.title} — ${r.item.summary} (참가자 ${r.evidence.participants.length}명)`)
    .join("\n");
  const personas = (body(results, "persona_goal")?.items ?? []).map((p) => `- ${p.name}: ${p.summary} / 목표: ${p.goals.join(", ")} / 불편: ${p.pains.join(", ")}`).join("\n");
  const numbered = hypotheses.map((h, i) => `${i + 1}. ${h}`).join("\n");
  const base = formatTranscripts(transcripts);
  if (kind === "insights") return base;
  if (kind === "hypotheses") return base + tag("가설", numbered);
  if (kind === "persona_goal" || kind === "persona_behavior" || kind === "persona_jtbd") return base + tag("인사이트", insights);
  if (kind === "features") return base + tag("인사이트", insights) + tag("페르소나", personas);
  const verdicts = (body(results, "hypotheses")?.items ?? []).map((h, i) => `${i + 1}. ${h.text} → ${VERDICT_LABEL[verdictOf(h, utterances).verdict]}. ${h.summary}`).join("\n");
  // 결론의 제안은 컨셉 3개를 바탕으로 쓴다. 예전 구조(MVP만 있음)면 MVP를 보낸다.
  const features = results.features?.body;
  if (isIdeation(features)) {
    const concepts = features.concepts.map((c, i) => `${i + 1}. [${SIZE_LABEL[i] ?? ""}] ${c.name} — ${c.summary} / 핵심 기능: ${c.features.join(", ")}`).join("\n");
    return base + tag("리서치 목적", purpose) + tag("가설 판정", verdicts) + tag("인사이트", insights) + tag("페르소나", personas) + tag("컨셉", concepts);
  }
  const mvp = (body(results, "features")?.mvp ?? []).map((f, i) => `${i + 1}. ${f.title} — ${f.reason}`).join("\n");
  return base + tag("리서치 목적", purpose) + tag("가설 판정", verdicts) + tag("인사이트", insights) + tag("페르소나", personas) + tag("MVP 추천 기능", mvp);
}

export async function generate(kind: Kind, config: { apiKey: string; model: string }, promptText: string, input: Input) {
  if (mocking()) {
    // 개발용: MOCK_FAIL=persona_goal처럼 주면 그 단계의 호출이 실패한 것처럼 군다(중간에 멈추고 다시 시도하는 길을 확인한다).
    // 개발용: MOCK_DELAY_MS=3000처럼 주면 가짜 호출이 그만큼 걸린다(정리 중 표시와 메뉴 이동을 확인한다).
    if (process.env.MOCK_DELAY_MS) await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS) || 0));
    if (process.env.MOCK_FAIL === kind) throw Object.assign(new Error("mock failure"), { status: 503 });
    return { output: mock(kind, input) as unknown, inputTokens: null, outputTokens: null };
  }
  const llm = new ChatOpenAI({ apiKey: config.apiKey, model: config.model, timeout: 120_000, maxRetries: 1 });
  const { raw, parsed } = await llm
    .withStructuredOutput(FORMAT[kind], { name: kind, method: "jsonSchema", strict: true, includeRaw: true })
    .invoke([
      ["system", promptText],
      ["human", buildInput(kind, input)],
    ]);
  const usage = "usage_metadata" in raw ? (raw.usage_metadata as { input_tokens?: number; output_tokens?: number } | undefined) : undefined;
  return { output: (parsed ?? null) as unknown, inputTokens: usage?.input_tokens ?? null, outputTokens: usage?.output_tokens ?? null };
}

// MOCK_AI=1일 때의 가짜 응답. 화면 모양을 보려는 것이라 그럴듯한 글을 쓰되, 번호는 올라 있는 전사본에서 고르고
// "근거 없음" 경로(없는 번호 Z-99, 진행자 번호)를 조금씩 섞는다. 글의 뜻은 전사본과 무관하다.
function mock(kind: Kind, { hypotheses, transcripts }: Input) {
  const all = transcripts.flatMap((t) => t.utterances);
  const mod = all.find((u) => u.role === "moderator")?.id ?? "Z-98";
  // 참가자마다 발언을 차례로 꺼낸다: pick(i, n)은 i번째 참가자부터 n명의 발언 하나씩
  const people = transcripts.map((t) => t.utterances.filter((u: Utterance) => u.role === "participant").map((u) => u.id)).filter((l) => l.length);
  const turn = new Map<number, number>();
  const pick = (start: number, n: number) =>
    Array.from({ length: Math.min(n, people.length) }, (_, k) => {
      const p = (start + k) % people.length;
      const i = turn.get(p) ?? 0;
      turn.set(p, i + 1);
      return people[p][i % people[p].length];
    });
  if (kind === "insights")
    return {
      // 코드 → 테마. 없는 번호(Z-99)와 진행자 번호를 섞어, 저장 전에 걸러지는지 본다. 6번 코드는 어느 테마에도 없다.
      codes: [
        { c: 1, name: "(가짜) 완료 표시가 늦게 뜸", utterance_ids: [...pick(0, 4), "Z-99"] },
        { c: 2, name: "(가짜) 소리가 애매함", utterance_ids: pick(0, 2) },
        { c: 3, name: "(가짜) 숫자가 실제와 다름", utterance_ids: [...pick(1, 3), mod] },
        { c: 4, name: "(가짜) 헛걸음함", utterance_ids: pick(2, 2) },
        { c: 5, name: "(가짜) 종류가 많아 헷갈림", utterance_ids: pick(0, 1) },
        { c: 6, name: "(가짜) 어느 테마에도 없는 코드", utterance_ids: pick(1, 1) },
        { c: 7, name: "(가짜) 진행자 발언뿐인 코드", utterance_ids: [mod] },
      ],
      themes: [
        { title: "(가짜) 완료 확인의 불안", type: "pain", definition: "가짜 응답이에요. 끝났는지 확인하지 못하는 경험이 들어가요. 동작 자체의 어려움은 빼요.", code_numbers: [1, 2] },
        { title: "(가짜) 믿을 수 있는 정보에 대한 바람", type: "need", definition: "가짜 응답이에요. 앱에 보이는 정보와 현장이 다른 경험이 들어가요.", code_numbers: [3, 4] },
        { title: "(가짜) 이용의 가치", type: "strength", definition: "가짜 응답이에요.", code_numbers: [5, 7] },
      ],
    };
  if (kind === "hypotheses")
    return {
      results: hypotheses.map((_, i) => ({
        h: i + 1,
        summary: `(가짜) ${i + 1}번 가설에 대해 참가자들이 한 말을 정리한 문장이에요.`,
        // 1번은 지지가 많고(일치), 2번은 반대가 많고(불일치), 3번은 한 명뿐(근거 부족)
        support_ids: i === 0 ? [...pick(0, 3), "Z-99"] : i === 1 ? pick(0, 1) : pick(0, 1),
        counter_ids: i === 0 ? pick(3, 1) : i === 1 ? pick(1, 3) : [],
        mixed_ids: i === 0 ? pick(4, 1) : [],
      })),
    };
  if (kind === "persona_goal")
    return {
      personas: ["(가짜) 출퇴근 정시형", "(가짜) 가끔 타는 여가형"].map((name, i) => ({
        name,
        summary: "가짜 응답이에요. 이 사람이 가장 바라는 것을 한 문장으로 써요.",
        goals: ["늦지 않게 도착하고 싶다", "끝났는지 바로 확인하고 싶다"],
        pains: ["앱의 정보를 믿기 어렵다"],
        behaviors: ["나가기 전에 앱을 확인한다", "끝난 뒤 앱을 다시 연다"],
        utterance_ids: [...pick(i * 2, 3), ...(i === 0 ? [mod] : [])],
      })),
    };
  if (kind === "features")
    return {
      mvp: ["(가짜) 완료 즉시 알림", "(가짜) 바로 쓸 수 있는 수 표시", "(가짜) 비교 가이드"].map((title, i) => ({ title, reason: "가짜 응답이에요. 어떤 문제를 어떻게 줄이는지 써요.", utterance_ids: pick(i, 3 - i) })),
      nice: [
        { title: "(가짜) 근거가 약한 기능", reason: "가짜 응답이에요. 한 명만 말했어요.", utterance_ids: pick(0, 1) },
        { title: "(가짜) 근거가 없는 기능", reason: "가짜 응답이에요. 번호가 걸러져야 해요.", utterance_ids: ["Z-96"] },
      ],
    };
  if (kind === "persona_behavior")
    return {
      archetypes: ["(가짜) 미리 확인하는 사람", "(가짜) 일단 해 보는 사람", "(가짜) 근거가 없는 유형"].map((name, i) => ({
        name,
        summary: "가짜 응답이에요. 이 유형의 행동을 한 문장으로 써요.",
        behaviors: ["나가기 전에 앱을 확인한다"],
        needs: ["끝났는지 바로 알고 싶다"],
        goals: i === 0 ? ["늦지 않게 도착하고 싶다"] : [],
        pains: ["앱의 정보를 믿기 어렵다"],
        // 세 번째는 근거가 모두 걸러진다(화면에 "추측"으로 표시돼야 한다)
        utterance_ids: i === 2 ? ["Z-93", mod] : pick(i * 2, 3),
      })),
    };
  if (kind === "persona_jtbd")
    return {
      jobs: ["(가짜) 시간에 쫓길 때", "(가짜) 처음 써 볼 때"].map((situation, i) => ({
        situation,
        story: "(가짜) ~할 때, 나는 ~하고 싶다. 그래서 ~할 수 있다.",
        utterance_ids: [...pick(i, 2), ...(i === 1 ? ["Z-94"] : [])],
        // 마지막 컷은 근거가 없다(화면에 "근거 없음"으로 보여야 한다)
        cuts: ([["hurry", "phone", "missing", "done"], ["confused", "search", "blocked", "relax"]] as const)[i].map((scene, k) => ({ text: `(가짜) ${k + 1}번째 컷에서 일어나는 일을 한 문장으로 써요.`, scene, utterance_ids: k === 3 ? [] : pick(i + k, 1) })),
      })),
    };
  return {
    problem: "(가짜) 누가, 어떤 상황에서, 무엇 때문에 어려움을 겪는지 쓰는 문제 정의 문장이에요.",
    insights: ["(가짜) 첫 번째 핵심 인사이트", "(가짜) 두 번째 핵심 인사이트", "(가짜) 세 번째 핵심 인사이트"],
    proposals: ["(가짜) 첫 번째 제안", "(가짜) 두 번째 제안"],
    strength: "(가짜) 지금 만족하는 것을 한 문장으로 써요.",
    limits: ["(가짜) 참가자 수가 적어요", "(가짜) 한 명만 말한 내용은 근거가 약해요"],
    utterance_ids: [...pick(0, 3), "Z-95"],
  };
}
