import "server-only";
import { cache } from "react";
import { embedConfig } from "./ai/embed";
import { getProject as readProject, getResults as readResults, getTranscript, loadForAnalysis, lastAnalysisAt, listInsights, listProjects, listTranscripts, remainingAnalyses, remainingSearches, usedLabels, utterancesToEmbed } from "./store";
import { createClient } from "./supabase/server";

// 화면이 읽는 데이터. 한 요청 안에서는 같은 값을 한 번만 읽는다(React cache). 같은 화면의 여러 구역이 함께 쓴다.
// 프로젝트 화면의 값은 모두 프로젝트 id를 받는다.
const db = cache(() => createClient());

export const getProjects = cache(async () => listProjects(await db()));
export const getProject = cache(async (project: string) => readProject(await db(), project));
export const getTranscripts = cache(async (project: string) => listTranscripts(await db(), project));
export const getUsedLabels = cache(async () => usedLabels(await db()));
export const getInsights = cache(async (project: string) => listInsights(await db(), project));
export const getResults = cache(async (project: string) => readResults(await db(), project));
// 프로젝트의 발언 전부. 결과의 발언 번호를 원문과 대조하고 인용 문장을 꺼낼 때 쓴다.
export const getUtterances = cache(async (project: string) => (await loadForAnalysis(await db(), project)).transcripts.flatMap((t) => t.utterances));
export const getLastAnalysisAt = cache(async (project: string) => lastAnalysisAt(await db(), project));
export const getRemainingAnalyses = cache(async () => remainingAnalyses(await db()));
export const getRemainingSearches = cache(async () => remainingSearches(await db()));
export const getTranscriptByLabel = cache(async (project: string, label: string) => getTranscript(await db(), project, label));

// 아직 검색용으로 읽어 두지 않은 참가자 발언 수. 0보다 크면 이번 검색이 "처음 한 번만 하는 준비"를 포함한다.
export const getPendingIndex = cache(async (project: string) => {
  const embedder = embedConfig();
  if (!embedder || (await getTranscripts(project)).length === 0) return 0;
  return (await utterancesToEmbed(await db(), project, embedder.model)).length;
});
