import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ChatOpenAI } from "@langchain/openai";
import { answerFormat, formatQuestions, formatTranscripts, promptVersion, responseFormat } from "@/lib/cluster";
import type { Transcript } from "@/lib/types";
import { mockAnswers, mockClusters } from "./fixture";

// 키와 모델 이름은 환경 변수에서만 읽는다. 코드에 모델 이름을 쓰지 않는다.
// MOCK_AI=1이면 키 없이도 가짜 응답을 쓴다. 배포(production)에서는 무시한다.
export const mocking = () => process.env.MOCK_AI === "1" && process.env.NODE_ENV !== "production";

export function aiConfig() {
  if (mocking()) return { apiKey: "mock", model: "mock" };
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  return apiKey && model ? { apiKey, model } : null;
}

// 질문이 없으면 v1(묶음), 질문이 있으면 v2(질문 기반). 파일에 버전이 더 쌓여도 자동으로 최신이 쓰이지 않는다.
export async function loadPrompt(version: "v1" | "v2" = "v1") {
  const prompt = promptVersion(await fs.readFile(path.join(process.cwd(), "prompts", "묶음.md"), "utf8"), version);
  if (!prompt) throw new Error(`prompts/묶음.md에서 프롬프트 버전(## ${version})과 코드 블록을 찾지 못했습니다.`);
  return prompt;
}

// AI를 한 번 부르고, 받은 것을 검사하지 않은 채 돌려준다. 형식 검사와 원문 대조는 부른 쪽에서 한다.
// 형식에 맞지 않는 응답이면 output이 null이다. 호출 자체가 실패하면 예외를 던진다.
export async function requestClusters(config: { apiKey: string; model: string }, promptText: string, transcripts: Transcript[]) {
  if (mocking()) return mockClusters(transcripts);
  const llm = new ChatOpenAI({ apiKey: config.apiKey, model: config.model, timeout: 120_000, maxRetries: 1 });
  const { raw, parsed } = await llm
    .withStructuredOutput(responseFormat, { name: "clusters", method: "jsonSchema", strict: true, includeRaw: true })
    .invoke([
      ["system", promptText],
      ["human", formatTranscripts(transcripts)],
    ]);
  const usage = "usage_metadata" in raw ? (raw.usage_metadata as { input_tokens?: number; output_tokens?: number } | undefined) : undefined;
  return { output: (parsed ?? null) as unknown, inputTokens: usage?.input_tokens ?? null, outputTokens: usage?.output_tokens ?? null };
}

// 질문 기반 분석(프롬프트 v2): AI를 한 번 부르고, 받은 것을 검사하지 않은 채 돌려준다. 형식 검사(parseAnswers)와 원문 대조는 부른 쪽에서 한다.
export async function requestAnswers(config: { apiKey: string; model: string }, promptText: string, transcripts: Transcript[], questions: string[]) {
  if (mocking()) return mockAnswers(transcripts, questions);
  const llm = new ChatOpenAI({ apiKey: config.apiKey, model: config.model, timeout: 120_000, maxRetries: 1 });
  const { raw, parsed } = await llm
    .withStructuredOutput(answerFormat, { name: "answers", method: "jsonSchema", strict: true, includeRaw: true })
    .invoke([
      ["system", promptText],
      ["human", `${formatTranscripts(transcripts)}\n\n${formatQuestions(questions)}`],
    ]);
  const usage = "usage_metadata" in raw ? (raw.usage_metadata as { input_tokens?: number; output_tokens?: number } | undefined) : undefined;
  return { output: (parsed ?? null) as unknown, inputTokens: usage?.input_tokens ?? null, outputTokens: usage?.output_tokens ?? null };
}
