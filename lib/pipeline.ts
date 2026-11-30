import "server-only";
import { getProject, getResults, getTranscripts, getUtterances } from "./data";
import { AVAILABLE, hypothesesMark, interviewsMark, statusOf, stepsFor, type Kind, type Now, type Status } from "./results";

// 프로젝트 화면들이 함께 쓰는 "지금 상태": 인터뷰, 결과, 단계마다 최신인지.
export async function getState(project: string) {
  const [info, transcripts, results, utterances] = await Promise.all([getProject(project), getTranscripts(project), getResults(project), getUtterances(project)]);
  const hypotheses = info?.hypotheses ?? [];
  const now: Now = { interviews: interviewsMark(transcripts), hypotheses: hypothesesMark(hypotheses), results };
  const status = (kind: Kind): { status: Status; reason?: string } => statusOf(kind, now);
  const steps = stepsFor(hypotheses.length > 0, AVAILABLE).map((kind) => ({ kind, status: status(kind).status, edited: results[kind]?.edited ?? false }));
  // 새 인터뷰가 있어요: 이미 만든 결과가 있는데 그 뒤로 인터뷰 목록이 바뀌었다.
  const changed = !!results.insights && status("insights").reason === "interviews";
  return { info, transcripts, results, utterances, hypotheses, status, steps, changed };
}
