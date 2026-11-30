"use server";

import { revalidatePath } from "next/cache";
import { aiConfig } from "@/lib/ai/cluster";
import { generate, loadPromptFor } from "@/lib/ai/generate";
import { CONCEPT_PROMPT, generateFeatures } from "@/lib/ai/ideate";
import { signedIn } from "@/lib/auth";
import { failure, failureFromError } from "@/lib/failure";
import { applyPatch, isIdeation, starsOf } from "@/lib/ideas";
import { isProjectId } from "@/lib/project";
import { KIND_LABEL, evidenceOf, hypothesesMark, idsOf, interviewsMark, isKind, mergeEdit, pruneInsights, sourceFor, toBody, type Bodies, type Kind } from "@/lib/results";
import { DAILY_RESULTS, editResult, getProject, getResults, loadForAnalysis, restoreResult, saveResult } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";

// 성공하면 { ok: true }. 실패하면 사용자에게 보여 줄 문구와, 다시 해서 풀릴 수 있는 실패인지(retry).
export type StepResult = { ok: true } | { ok: false; message: string; retry: boolean };

// 결과 하나를 AI로 만든다. [정리 시작]은 화면이 이 액션을 단계마다 차례로 부른다(한 단계가 끝날 때마다 저장되어, 중간에 실패해도 앞 단계는 남는다).
// 근거 규칙: AI는 발언 번호만 돌려주고, 여기서 이 프로젝트의 원문과 대조한다. 없는 번호와 진행자 발언은 근거로 세지 않는다.
// part "concepts": 아이디어·컨셉 단계에서 컨셉만 다시 만든다(사람이 고른 아이디어와 해석을 재료로).
export async function runStep(project: string, kind: Kind, part?: "concepts"): Promise<StepResult> {
  const fail = (message: string, retry = false): StepResult => ({ ok: false, message, retry });
  // 개발 환경에서만 원인(키, 모델 이름, 크레딧)을 문구에 쓴다. 배포에서는 서버 기록에만 남는다.
  const dev = process.env.NODE_ENV !== "production";
  const fromFailure = (f: ReturnType<typeof failure>) => fail(f.message, f.retry);

  const db = await createClient();
  if (!isProjectId(project) || !isKind(kind) || !(await signedIn(db))) return fail("프로젝트를 찾지 못했어요. 프로젝트 목록에서 다시 들어와 주세요.");
  const info = await getProject(db, project);
  if (!info) return fail("프로젝트를 찾지 못했어요. 프로젝트 목록에서 다시 들어와 주세요.");
  const { transcripts } = await loadForAnalysis(db, project);
  if (transcripts.length === 0) return fail("인터뷰를 먼저 올려 주세요.");
  if (kind === "hypotheses" && info.hypotheses.length === 0) return fail("판정할 가설이 없어요. 홈에서 가설을 먼저 써 주세요.");
  const results = await getResults(db, project);
  if (kind !== "insights" && kind !== "hypotheses" && !results.insights) return fail("먼저 인사이트를 만들어 주세요.");

  const conceptsOnly = kind === "features" && part === "concepts";
  if (conceptsOnly) {
    const now = results.features?.body;
    if (!isIdeation(now)) return fail("아이디어가 아직 없어요. 먼저 아이디어·컨셉을 만들어 주세요.");
    if (starsOf(now).size === 0) return fail("★를 준 아이디어가 없어요. 아이디어에 ★를 하나 이상 주세요.");
  }

  const config = aiConfig();
  if (!config) return fromFailure(failure("setup", { task: "analysis", dev }));
  const loaded = await loadPromptFor(kind);
  // 컨셉만 다시 만들 때는 컨셉 프롬프트의 버전을 기록한다
  const prompt = conceptsOnly ? { ...loaded, version: CONCEPT_PROMPT.version } : loaded;
  const existing = !!results[kind];

  // AI를 부르기 전에 기록부터 남긴다. 하루 30회 제한은 이 행을 넣을 때 DB가 건다.
  const { data: run, error: refused } = await db.from("result_runs").insert({ project_id: project, kind: conceptsOnly ? "concepts" : kind, prompt_version: prompt.version, model: config.model }).select("id").single();
  if (refused) {
    if (refused.code === "23514") return fromFailure(failure("limit", { task: "analysis", dev, max: DAILY_RESULTS }));
    console.error("만들기 기록 저장 실패:", refused.code, refused.message);
    return fromFailure(failure("start", { task: "analysis", dev }));
  }
  const started = Date.now();
  const finish = async (result: Record<string, unknown>) => {
    const { error } = await db.from("result_runs").update({ ...result, duration_ms: Date.now() - started }).eq("id", run.id);
    if (error) console.error("만들기 기록 갱신 실패:", error.code, error.message);
  };

  const input = { purpose: info.purpose, hypotheses: info.hypotheses, transcripts, results };
  let response;
  try {
    // 아이디어·컨셉은 호출이 두 번이라 따로 만든다(돌려주는 output이 이미 저장할 모양이다).
    response = kind === "features" ? await generateFeatures(config, prompt.text, input, conceptsOnly ? "concepts" : "all", results.features?.body) : await generate(kind, config, prompt.text, input);
  } catch (e) {
    // 키 값이 섞여 나오지 않도록 오류 이름과 상태 코드만 남긴다
    const err = e as { name?: string; status?: number; code?: string };
    console.error("OpenAI 호출 실패:", kind, err.name, err.status, err.code);
    await finish({ status: "api_error" });
    return fromFailure(failureFromError(e, { task: "analysis", dev }));
  }
  const tokens = { input_tokens: response.inputTokens, output_tokens: response.outputTokens };

  const parsed = kind === "features" ? response.output : toBody(kind, response.output, info.hypotheses);
  if (!parsed) {
    await finish({ status: "format_error", ...tokens });
    return fromFailure(failure("format", { task: "analysis", dev, existing }));
  }

  // 원문 대조(기록용 통계). 화면도 그릴 때 같은 대조를 다시 한다.
  const utterances = transcripts.flatMap((t) => t.utterances);
  // 묶기(코드 → 테마)는 AI가 준 번호를 코드 기준으로 세고, 통과하지 못한 번호를 저장하기 전에 뺀다(번호가 안 남은 코드는 버린다).
  const codes = kind === "insights" ? (parsed as Bodies["insights"]).codes : undefined;
  const evidence = evidenceOf(codes ? codes.flatMap((c) => c.ids) : idsOf(parsed), utterances);
  const body = kind === "insights" ? pruneInsights(parsed as Bodies["insights"], utterances) : parsed;
  if (kind === "insights" && (body as Bodies["insights"]).items.every((item) => item.ids.length === 0)) {
    // 테마가 모두 근거를 잃었다: 보여 줄 것이 없으므로 형식 오류와 같이 다룬다(기존 결과는 그대로 둔다).
    await finish({ status: "format_error", ...tokens, id_total: evidence.checked.length, id_verified: 0 });
    return fromFailure(failure("format", { task: "analysis", dev, existing }));
  }
  const dropped = evidence.checked.flatMap((c) => (c.status === "verified" ? [] : [{ id: c.id, reason: c.status }]));

  const now = { interviews: interviewsMark(transcripts.map((t) => ({ label: t.label, total: t.utterances.length }))), hypotheses: hypothesesMark(info.hypotheses), results };
  const failedSave = await saveResult(db, project, kind, body, sourceFor(kind, now));
  if (failedSave) {
    console.error("결과 저장 실패:", kind, failedSave);
    await finish({ status: "save_error", ...tokens });
    return fromFailure(failure("save", { task: "analysis", dev, existing }));
  }
  await finish({ status: "ok", ...tokens, id_total: evidence.checked.length, id_verified: evidence.verified.length, dropped });
  revalidatePath(`/projects/${project}`, "layout");
  return { ok: true };
}

// 서로 기다릴 필요가 없는 단계를 동시에 돌린다(지금은 묶기와 가설 판정). 화면이 서버 액션을 여러 개 불러도 하나씩 차례로 실행되기 때문에,
// 동시에 돌리려면 서버 안에서 함께 불러야 한다. 단계마다 결과는 따로 저장되고, 실패한 단계만 failed로 돌려준다(성공한 단계는 남는다).
export type TogetherResult = { ok: true } | { ok: false; failed: Kind[]; kind: Kind; message: string; retry: boolean };
export async function runTogether(project: string, kinds: Kind[]): Promise<TogetherResult> {
  if (!Array.isArray(kinds) || kinds.length === 0 || kinds.length > 3 || !kinds.every(isKind)) return { ok: false, failed: [], kind: "insights", message: "실행할 단계를 읽지 못했어요.", retry: false };
  const results = await Promise.all(kinds.map((kind) => runStep(project, kind)));
  const failed = kinds.filter((_, i) => !results[i].ok);
  if (failed.length === 0) return { ok: true };
  const first = results[kinds.indexOf(failed[0])] as Extract<StepResult, { ok: false }>;
  return { ok: false, failed, kind: failed[0], message: first.message, retry: failed.every((k) => (results[kinds.indexOf(k)] as { retry?: boolean }).retry) };
}

// 사람이 고친 내용을 저장한다. 화면이 보낸 값에서 글자만 받는다: 발언 번호, 가설 문장, 항목 수는 저장된 것을 그대로 둔다(mergeEdit).
export async function saveEdit(project: string, kind: Kind, sent: unknown): Promise<string | null> {
  const failed = "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  const db = await createClient();
  if (!isProjectId(project) || !isKind(kind) || !(await signedIn(db))) return failed;
  const stored = (await getResults(db, project))[kind];
  if (!stored) return `${KIND_LABEL[kind]} 결과를 찾지 못했어요. 화면을 새로 고쳐 주세요.`;
  if (!(await editResult(db, project, kind, mergeEdit(stored.body, sent)))) return failed;
  revalidatePath(`/projects/${project}`, "layout");
  return null;
}

// 다시 만들기 직전의 내용으로 되돌린다(D-08: 바로 이전 버전 1개).
export async function restorePrevious(project: string, kind: Kind): Promise<string | null> {
  const db = await createClient();
  if (!isProjectId(project) || !isKind(kind) || !(await signedIn(db)) || !(await restoreResult(db, project, kind))) return "되돌리지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  revalidatePath(`/projects/${project}`, "layout");
  return null;
}

// 아이디어·컨셉에서 사람이 하는 것: ★ 주기(질문마다 3개까지), 내 메모 쓰기(인사이트 테마 카드), 아이디어 직접 추가.
// 화면이 보낸 변경에서 정해진 값만 받는다(lib/ideas.ts의 applyPatch). 성공하면 null, 실패하면 보여 줄 문구.
export async function patchIdeas(project: string, patch: unknown): Promise<string | null> {
  const failed = "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  const db = await createClient();
  if (!isProjectId(project) || !(await signedIn(db))) return failed;
  const stored = (await getResults(db, project)).features;
  if (!stored || !isIdeation(stored.body)) return failed;
  const next = applyPatch(stored.body, patch);
  if (!next) return "받을 수 없는 값이에요. 화면을 새로 고치고 다시 시도해 주세요.";
  if (!(await editResult(db, project, "features", next))) return failed;
  // ★는 화면이 이미 바꿔 보여 주고 있어 새로 그리지 않는다(누를 때마다 새로 그리면 느리다). 아이디어 추가와 메모는 새로 그린다.
  if ((patch as { type?: string }).type !== "star") revalidatePath(`/projects/${project}`, "layout");
  return null;
}
