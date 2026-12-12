// 전사본과 발언을 DB에 넣고 읽는다. 받은 클라이언트의 사용자 세션으로 접근하므로 RLS가 남의 행을 가린다.
// v2: 읽고 쓰는 함수는 모두 프로젝트 id를 받아 그 프로젝트의 행만 다룬다. project_id가 빈 행(v1이 만든 행)은 어느 프로젝트에도 나오지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { signedIn } from "./auth";
import type { Checked } from "./evidence";
import { isProjectId, type ProjectInput } from "./project";
import { isKind, type Kind, type Results, type Source } from "./results";
import { MAX_TRANSCRIPTS, type Parsed } from "./transcript";
import type { Transcript, Utterance } from "./types";

export type TranscriptSummary = { label: string; meta: string; total: number; participant: number };

type DbError = { code?: string; message: string };

// 저장에 성공하면 null, 실패하면 사용자에게 보여 줄 문구를 돌려준다. duplicate는 같은 라벨이 이미 있어서 실패했다는 뜻이다.
// 전사본과 발언은 DB 함수 save_transcript 한 번으로 저장한다(한 트랜잭션: 둘 다 되거나 둘 다 안 된다).
export async function saveTranscript(
  db: SupabaseClient,
  project: string,
  t: Extract<Parsed, { ok: true }>,
): Promise<{ message: string; duplicate: boolean } | null> {
  const { error } = await db.rpc("save_project_transcript", {
    p_project: project,
    p_label: t.label,
    p_meta: t.meta,
    p_char_count: t.charCount,
    p_utterances: t.utterances.map((u) => ({ utterance_id: u.id, seq: u.seq, speaker_role: u.role, text: u.text })),
  });
  return error ? { message: explain(error, t.label), duplicate: error.code === "23505" } : null;
}

function explain(error: DbError, label: string): string {
  // 라벨과 20건 제한은 아직 프로젝트가 아니라 사용자 단위다(v1 제약. 발표 뒤에 프로젝트 단위로 푼다). 그래서 다른 프로젝트의 인터뷰도 함께 센다.
  if (error.code === "23505") return `참가자 ${label} 인터뷰가 이미 있어요. 이 프로젝트 목록에 있으면 먼저 지우고 다시 올려 주세요. 목록에 없으면 다른 프로젝트에서 같은 참가자 이름을 쓰고 있어요.`;
  if (error.code === "23514" && error.message.includes("건까지"))
    return `인터뷰는 모든 프로젝트를 합쳐 ${MAX_TRANSCRIPTS}건까지 올릴 수 있어요. 쓰지 않는 인터뷰를 지우고 다시 올려 주세요.`;
  if (error.code === "23503") return "프로젝트를 찾지 못했어요. 프로젝트 목록에서 다시 들어와 주세요.";
  console.error("전사본 저장 실패:", error.code, error.message);
  return "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}

export async function listTranscripts(db: SupabaseClient, project: string): Promise<TranscriptSummary[]> {
  if (!(await signedIn(db))) return [];
  const { data, error } = await db
    .from("transcripts")
    .select("participant_label, meta, utterances(speaker_role)")
    .eq("project_id", project)
    .order("participant_label");
  if (error) throw new Error(`전사본 목록을 불러오지 못했습니다(${error.code}).`);
  return data.map((t) => ({
    label: t.participant_label,
    meta: t.meta,
    total: t.utterances.length,
    participant: t.utterances.filter((u) => u.speaker_role === "participant").length,
  }));
}

// 이 사용자가 쓰고 있는 참가자 라벨 전부(다른 프로젝트와 v1 행 포함). 라벨과 20건 제한이 사용자 단위라서, 빈 라벨을 고르고 남은 자리를 셀 때는 이것을 쓴다.
export async function usedLabels(db: SupabaseClient): Promise<string[]> {
  if (!(await signedIn(db))) return [];
  const { data, error } = await db.from("transcripts").select("participant_label");
  if (error) throw new Error(`전사본 목록을 불러오지 못했습니다(${error.code}).`);
  return data.map((t) => t.participant_label as string);
}

export async function getTranscript(db: SupabaseClient, project: string, label: string): Promise<Transcript | null> {
  if (!(await signedIn(db))) return null;
  const { data, error } = await db
    .from("transcripts")
    .select("participant_label, meta, utterances(utterance_id, seq, speaker_role, text)")
    .eq("project_id", project)
    .eq("participant_label", label)
    .order("seq", { referencedTable: "utterances" })
    .maybeSingle();
  if (error) throw new Error(`전사본을 불러오지 못했습니다(${error.code}).`);
  if (!data) return null;
  return {
    label: data.participant_label,
    meta: data.meta,
    utterances: data.utterances.map((u) => ({
      id: u.utterance_id,
      label: data.participant_label,
      seq: u.seq,
      role: u.speaker_role,
      text: u.text,
    })),
  };
}

// ───────────── 주제 분류 ─────────────

export const DAILY_ANALYSES = 10;

// 근거의 입장(stance): 묶음의 근거는 모두 support. 질문 결과에서는 support(지지), counter(반대), mixed(한 발언 안에 양쪽).
export type StoredEvidence = Checked & { stance: "support" | "counter" | "mixed" };
// kind: cluster(묶음), answer(질문 하나의 결과, title이 질문), discovery(질문 밖의 발견)
export type StoredInsight = { id: string; kind: "cluster" | "answer" | "discovery"; title: string; summary: string; evidence: StoredEvidence[] };

// 분석에 보낼 전사본 전체와, 발언 ID → DB 행 번호(근거를 연결할 때 쓴다).
export async function loadForAnalysis(db: SupabaseClient, project: string): Promise<{ transcripts: Transcript[]; pk: Map<string, string> }> {
  const { data, error } = await db
    .from("transcripts")
    .select("participant_label, meta, utterances(id, utterance_id, seq, speaker_role, text)")
    .eq("project_id", project)
    .order("participant_label")
    .order("seq", { referencedTable: "utterances" });
  if (error) throw new Error(`전사본을 불러오지 못했습니다(${error.code}).`);
  const pk = new Map<string, string>();
  const transcripts = data.map((t) => ({
    label: t.participant_label as string,
    meta: t.meta as string,
    utterances: t.utterances.map((u): Utterance => {
      pk.set(u.utterance_id, u.id);
      return { id: u.utterance_id, label: t.participant_label, seq: u.seq, role: u.speaker_role, text: u.text };
    }),
  }));
  return { transcripts, pk };
}

// 저장된 인사이트. 인용 문장은 evidence에 없다: 연결된 발언(utterances)의 원문을 읽어 온다.
export async function listInsights(db: SupabaseClient, project: string): Promise<StoredInsight[]> {
  if (!(await signedIn(db))) return [];
  const { data, error } = await db
    .from("insights")
    .select("id, kind, title, summary, evidence(returned_id, status, stance, position, utterances(utterance_id, seq, speaker_role, text))")
    .eq("project_id", project)
    .order("position")
    .order("position", { referencedTable: "evidence" });
  if (error) throw new Error(`인사이트를 불러오지 못했습니다(${error.code}).`);
  return data.map((i) => ({
    id: i.id,
    kind: i.kind as StoredInsight["kind"],
    title: i.title,
    summary: i.summary,
    evidence: i.evidence.map((e): StoredEvidence => {
      // 연결된 발언은 한 행뿐이다. 라이브러리 타입이 배열로 볼 때를 대비해 둘 다 받는다.
      const u = (Array.isArray(e.utterances) ? e.utterances[0] : e.utterances) as
        | { utterance_id: string; seq: number; speaker_role: Utterance["role"]; text: string }
        | null
        | undefined;
      const stance = (e.stance ?? "support") as StoredEvidence["stance"];
      if (e.status !== "verified" || !u) return { id: e.returned_id, status: e.status === "moderator" ? "moderator" : "not_found", stance };
      return {
        id: e.returned_id,
        status: "verified",
        stance,
        utterance: { id: u.utterance_id, label: u.utterance_id.split("-")[0], seq: u.seq, role: u.speaker_role, text: u.text },
      };
    }),
  }));
}

// 가장 최근에 성공(저장)한 분석의 시각(ISO). 지금 보이는 묶음이 이 분석의 결과다. 성공한 분석이 없으면 null. 리포트의 "분석한 날"에 쓴다.
export async function lastAnalysisAt(db: SupabaseClient, project: string): Promise<string | null> {
  if (!(await signedIn(db))) return null;
  const { data, error } = await db.from("analysis_runs").select("created_at").eq("project_id", project).eq("status", "ok").order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error(`분석 기록을 불러오지 못했습니다(${error.code}).`);
  return data[0]?.created_at ?? null;
}

// 오늘(한국 시간 자정 기준) 남은 분석 횟수. 실제 제한은 DB 트리거가 건다. 이 값은 화면 표시용이다.
export async function remainingAnalyses(db: SupabaseClient): Promise<number> {
  if (!(await signedIn(db))) return DAILY_ANALYSES;
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 한국은 서머타임이 없어 +9시간 고정
  const { count, error } = await db
    .from("analysis_runs")
    .select("id", { count: "exact" }) // head: true로 세면 표가 없을 때도 오류 없이 넘어가서 쓰지 않는다
    .gte("created_at", `${today}T00:00:00+09:00`)
    .neq("status", "api_error") // OpenAI가 요청을 거부해 응답이 없던 실패는 세지 않는다(DB 트리거와 같은 기준)
    .limit(1);
  if (error) throw new Error(`분석 기록을 불러오지 못했습니다(${error.code}).`);
  return Math.max(0, DAILY_ANALYSES - (count ?? 0));
}

// ───────────── 검색 · 찾기 ─────────────

export const RETRIEVE_COUNT = 30; // 한 번에 가져오는 발언 수. DB 함수 match_utterances의 상한(30)과 같다

// 이 프로젝트에서, 지금 모델로 임베딩이 아직 없는 참가자 발언. 진행자 발언은 임베딩하지 않는다.
export async function utterancesToEmbed(db: SupabaseClient, project: string, model: string): Promise<{ pk: string; text: string }[]> {
  const [people, done] = await Promise.all([
    db.from("utterances").select("id, text, transcripts!inner(project_id)").eq("transcripts.project_id", project).eq("speaker_role", "participant"),
    db.from("utterance_embeddings").select("utterance_pk").eq("model", model),
  ]);
  if (people.error) throw new Error(`발언을 불러오지 못했습니다(${people.error.code}).`);
  if (done.error) throw new Error(`임베딩을 불러오지 못했습니다(${done.error.code}).`);
  const have = new Set(done.data.map((r) => r.utterance_pk as string));
  return people.data.filter((u) => !have.has(u.id)).map((u) => ({ pk: u.id as string, text: u.text as string }));
}

export async function saveEmbeddings(db: SupabaseClient, model: string, rows: { pk: string; vector: number[] }[]) {
  const { error } = await db
    .from("utterance_embeddings")
    .upsert(rows.map((r) => ({ utterance_pk: r.pk, model, embedding: r.vector })), { onConflict: "utterance_pk", ignoreDuplicates: true });
  if (error) throw new Error(`임베딩을 저장하지 못했습니다(${error.code}).`);
}

// 질문 벡터와 가까운 참가자 발언의 행 번호와 유사도, 가까운 순.
export async function matchUtterances(db: SupabaseClient, project: string, vector: number[], model: string): Promise<{ pk: string; similarity: number }[]> {
  const { data, error } = await db.rpc("match_project_utterances", { p_project: project, query_embedding: vector, p_model: model, match_count: RETRIEVE_COUNT });
  if (error) throw new Error(`비슷한 발언을 찾지 못했습니다(${error.code}).`);
  return (data as { utterance_pk: string; similarity: number }[]).map((r) => ({ pk: r.utterance_pk, similarity: r.similarity }));
}

export const DAILY_SEARCHES = 30;

const toUtterance = (r: { utterance_id: string; seq: number; speaker_role: Utterance["role"]; text: string }): Utterance => ({
  id: r.utterance_id,
  label: r.utterance_id.split("-")[0],
  seq: r.seq,
  role: r.speaker_role,
  text: r.text,
});

// 행 번호(pk)로 발언을 읽는다. 돌려주는 순서는 pks와 같다(가까운 순을 지킨다).
export async function utterancesByPk(db: SupabaseClient, pks: string[]): Promise<Utterance[]> {
  if (pks.length === 0) return [];
  const { data, error } = await db.from("utterances").select("id, utterance_id, seq, speaker_role, text").in("id", pks);
  if (error) throw new Error(`발언을 불러오지 못했습니다(${error.code}).`);
  const byPk = new Map(data.map((r) => [r.id as string, toUtterance(r)]));
  if (byPk.size !== new Set(pks).size) throw new Error("가져온 발언 중 일부를 읽지 못했습니다."); // 순서를 맞춰 쓰는 쪽이 어긋나지 않게 한다
  return pks.map((pk) => byPk.get(pk)!);
}

// 발언 ID(A-04)로 이 프로젝트의 원문을 읽는다. 정확히 일치하는 ID만 찾고, 없는 ID와 다른 프로젝트의 ID는 결과에 없다.
export async function utterancesById(db: SupabaseClient, project: string, ids: string[]): Promise<Utterance[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db
    .from("utterances")
    .select("utterance_id, seq, speaker_role, text, transcripts!inner(project_id)")
    .eq("transcripts.project_id", project)
    .in("utterance_id", ids);
  if (error) throw new Error(`발언을 불러오지 못했습니다(${error.code}).`);
  return data.map(toUtterance);
}

// 오늘(한국 시간 자정 기준) 남은 검색 횟수. 실제 제한은 DB 트리거가 건다. 이 값은 화면 표시용이다.
export async function remainingSearches(db: SupabaseClient): Promise<number> {
  if (!(await signedIn(db))) return DAILY_SEARCHES;
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const { count, error } = await db
    .from("search_runs")
    .select("id", { count: "exact" })
    .gte("created_at", `${today}T00:00:00+09:00`)
    .neq("status", "api_error") // DB 트리거와 같은 기준
    .limit(1);
  if (error) throw new Error(`검색 기록을 불러오지 못했습니다(${error.code}).`);
  return Math.max(0, DAILY_SEARCHES - (count ?? 0));
}

// ───────────── 프로젝트 (v2) ─────────────

export type ProjectSummary = { id: string; name: string; purpose: string; interviews: number; hypotheses: number };

export async function listProjects(db: SupabaseClient): Promise<ProjectSummary[]> {
  if (!(await signedIn(db))) return [];
  const { data, error } = await db.from("projects").select("id, name, purpose, transcripts(id), hypotheses(id)").order("created_at", { ascending: false });
  if (error) throw new Error(`프로젝트 목록을 불러오지 못했습니다(${error.code}).`);
  return data.map((p) => ({ id: p.id, name: p.name, purpose: p.purpose, interviews: p.transcripts.length, hypotheses: p.hypotheses.length }));
}

export type Project = { id: string; name: string; purpose: string; hypotheses: string[] };

// 프로젝트 하나. 없거나 남의 프로젝트면(RLS가 가린다) null.
export async function getProject(db: SupabaseClient, id: string): Promise<Project | null> {
  if (!isProjectId(id) || !(await signedIn(db))) return null;
  const { data, error } = await db.from("projects").select("id, name, purpose, hypotheses(position, text)").eq("id", id).order("position", { referencedTable: "hypotheses" }).maybeSingle();
  if (error) throw new Error(`프로젝트를 불러오지 못했습니다(${error.code}).`);
  return data && { id: data.id, name: data.name, purpose: data.purpose, hypotheses: data.hypotheses.map((h) => h.text as string) };
}

// 이름·목적·가설을 고친다. 성공하면 null, 실패하면 사용자에게 보여 줄 문구.
export async function updateProject(db: SupabaseClient, id: string, p: ProjectInput): Promise<string | null> {
  const failed = "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  const { data, error } = await db.from("projects").update({ name: p.name, purpose: p.purpose }).eq("id", id).select("id");
  if (error || data.length === 0) {
    console.error("프로젝트 수정 실패:", error?.code, error?.message ?? "행 없음");
    return failed;
  }
  const { error: hypError } = await db.rpc("set_hypotheses", { p_project: id, p_texts: p.hypotheses });
  if (hypError) console.error("가설 저장 실패:", hypError.code, hypError.message);
  return hypError ? failed : null;
}

// 프로젝트 이름만 바꾼다(목적과 가설은 건드리지 않는다). 바뀐 행이 없으면 false.
export async function renameProject(db: SupabaseClient, id: string, name: string): Promise<boolean> {
  const { data, error } = await db.from("projects").update({ name }).eq("id", id).select("id");
  if (error) console.error("프로젝트 이름 수정 실패:", error.code, error.message);
  return !error && data.length === 1;
}

// 프로젝트 하나를 지운다. 지워진 행이 없으면(남의 프로젝트, 없는 id) false.
export async function deleteProject(db: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await db.from("projects").delete().eq("id", id).select("id");
  if (error) console.error("프로젝트 삭제 실패:", error.code, error.message);
  return !error && data.length === 1;
}

// 성공하면 새 프로젝트의 id, 실패하면 사용자에게 보여 줄 문구(message). 가설 저장이 실패하면 방금 만든 프로젝트를 지워 반쯤 만들어진 프로젝트가 남지 않게 한다.
export async function createProject(db: SupabaseClient, p: ProjectInput): Promise<{ id: string } | { message: string }> {
  const failed = { message: "프로젝트를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  const { data, error } = await db.from("projects").insert({ name: p.name, purpose: p.purpose }).select("id").single();
  if (error) {
    console.error("프로젝트 저장 실패:", error.code, error.message);
    return failed;
  }
  if (p.hypotheses.length === 0) return { id: data.id };
  const { error: hypError } = await db.rpc("set_hypotheses", { p_project: data.id, p_texts: p.hypotheses });
  if (!hypError) return { id: data.id };
  console.error("가설 저장 실패:", hypError.code, hypError.message);
  await db.from("projects").delete().eq("id", data.id);
  return failed;
}

// ───────────── 결과 (v2: 묶음·가설 판정·페르소나·기능·결론) ─────────────

export const DAILY_RESULTS = 30; // DB 트리거 result_runs_limit와 같다

// 프로젝트의 결과 전부. 종류마다 1행이다.
export async function getResults(db: SupabaseClient, project: string): Promise<Results> {
  if (!(await signedIn(db))) return {};
  const { data, error } = await db.from("project_results").select("kind, body, edited, source, updated_at, previous").eq("project_id", project);
  if (error) throw new Error(`결과를 불러오지 못했습니다(${error.code}).`);
  const out: Results = {};
  for (const r of data) if (isKind(r.kind)) out[r.kind] = { body: r.body, edited: r.edited, source: (r.source ?? {}) as Source, updatedAt: r.updated_at, hasPrevious: r.previous !== null };
  return out;
}

// AI가 만든 결과를 저장한다. 이미 있으면 직전 내용을 previous에 남기고 덮어쓴다(고친 표시는 지운다). 실패하면 오류 코드.
export async function saveResult(db: SupabaseClient, project: string, kind: Kind, body: unknown, source: Source): Promise<string | null> {
  const { data: old, error: readError } = await db.from("project_results").select("id, body").eq("project_id", project).eq("kind", kind).maybeSingle();
  if (readError) return readError.code ?? "read";
  const { error } = old
    ? await db.from("project_results").update({ body, edited: false, previous: old.body, source }).eq("id", old.id)
    : await db.from("project_results").insert({ project_id: project, kind, body, source });
  return error ? (error.code ?? "save") : null;
}

// 사람이 고친 내용을 저장한다. source는 그대로 둔다(무엇을 보고 만든 결과인지는 바뀌지 않았다).
export async function editResult(db: SupabaseClient, project: string, kind: Kind, body: unknown): Promise<boolean> {
  const { data, error } = await db.from("project_results").update({ body, edited: true }).eq("project_id", project).eq("kind", kind).select("id");
  if (error) console.error("결과 수정 실패:", error.code, error.message);
  return !error && data.length === 1;
}

// 다시 만들기 직전의 내용으로 되돌린다(지금 내용과 서로 바꾼다. 한 번 더 누르면 다시 돌아온다). 되돌릴 것이 없으면 false.
export async function restoreResult(db: SupabaseClient, project: string, kind: Kind): Promise<boolean> {
  const { data, error } = await db.from("project_results").select("id, body, previous").eq("project_id", project).eq("kind", kind).maybeSingle();
  if (error || !data?.previous) return false;
  // 되돌린 내용은 다시 정리할 때 확인 없이 덮어쓰지 않도록 "고친 내용"으로 표시한다
  const { error: failed } = await db.from("project_results").update({ body: data.previous, previous: data.body, edited: true }).eq("id", data.id);
  if (failed) console.error("결과 되돌리기 실패:", failed.code, failed.message);
  return !failed;
}
