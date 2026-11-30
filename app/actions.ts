"use server";

import fs from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { ensureUser, signOut, signedIn } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isProjectId } from "@/lib/project";
import { saveTranscript, usedLabels } from "@/lib/store";
import type { Roles } from "@/lib/speakers";
import { MAX_CHARS, TOO_LONG_FACT, parseForSave, parseTranscript, type Problem } from "@/lib/transcript";

// 모든 액션은 문제 목록을 돌려준다. 빈 배열이면 성공이다.

// 파일 하나를 저장한 결과. problems가 비어 있으면 성공이고, label은 저장된 참가자 라벨이다(파일에 라벨이 없으면 서버가 정한 글자).
export type UploadResult = { problems: Problem[]; label?: string };

// 업로드와 샘플 불러오기가 함께 쓰는 검사·저장 경로. 브라우저에서 검사했어도 여기서 다시 검사한다.
async function save(project: string, raw: string, roles?: Roles): Promise<UploadResult> {
  if (!isProjectId(project)) return { problems: [{ message: "프로젝트를 찾지 못했어요. 프로젝트 목록에서 다시 들어와 주세요." }] };
  const first = parseTranscript(raw, "A", roles);
  if (!first.ok) return { problems: first.problems }; // 형식이 틀리면 작업 공간(익명 사용자)도 만들지 않는다
  const db = await ensureUser();
  if (!db) return { problems: [{ message: "작업 공간을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요." }] };

  // 라벨이 없는 파일은 지금 올라가 있는 라벨 중 비어 있는 글자를 붙인다. 동시에 올려 같은 글자를 잡으면 한 번 더 시도한다.
  for (let attempt = 0; ; attempt++) {
    const used = first.autoLabel ? await usedLabels(db) : []; // 라벨은 프로젝트가 달라도 겹칠 수 없어서 사용자의 라벨 전부를 본다
    const parsed = parseForSave(raw, used, roles);
    if (!parsed.ok) return { problems: parsed.problems };
    const failure = await saveTranscript(db, project, parsed);
    if (!failure) return { problems: [], label: parsed.label };
    if (!(first.autoLabel && failure.duplicate && attempt === 0)) return { problems: [{ message: failure.message }] };
  }
}

// 화면이 보낸 화자 역할(화자 확인에서 고른 값)을 믿지 않고 모양부터 확인한다. 규칙 검사(참가자 있음, 1:1 인터뷰만)는 parseTranscript가 다시 한다.
function cleanRoles(roles: unknown): Roles | undefined | null {
  if (roles === undefined) return undefined;
  if (typeof roles !== "object" || roles === null || Array.isArray(roles)) return null;
  const entries = Object.entries(roles);
  if (entries.length > 26 || entries.some(([k, v]) => k.length > 40 || (v !== "moderator" && v !== "participant"))) return null;
  return Object.fromEntries(entries) as Roles;
}

export async function upload(project: string, text: string, roles?: Roles): Promise<UploadResult> {
  const clean = cleanRoles(roles);
  if (clean === null) return { problems: [{ message: "화자 역할을 읽지 못했어요. 화자를 다시 확인해 주세요." }] };
  if (typeof text !== "string" || text.length > MAX_CHARS * 2)
    return { problems: [{ message: `파일이 너무 커요. ${TOO_LONG_FACT}` }] };
  return save(project, text, clean); // 화면을 새로 고치는 일은 파일 여러 개를 모두 올린 뒤 refreshAfterUpload가 한 번만 한다
}

// 올리기를 모두 마친 뒤 목록과 남은 자리를 새로 고친다(파일마다 새로 그리지 않는다).
export async function refreshAfterUpload(): Promise<void> {
  revalidatePath("/", "layout");
}

export async function loadSamples(project: string): Promise<Problem[]> {
  const dir = path.join(process.cwd(), "data", "interviews");
  const names = (await fs.readdir(dir)).filter((name) => /^interview_[A-Z]\.txt$/.test(name)).sort();
  let problems: Problem[] = [];
  for (const name of names) {
    problems = (await save(project, await fs.readFile(path.join(dir, name), "utf8"))).problems.map((p) => ({
      ...p,
      message: `${name}: ${p.message}`,
    }));
    if (problems.length) break; // 앞에서 저장한 전사본은 남긴다. 목록에서 확인하고 지울 수 있다.
  }
  revalidatePath("/", "layout");
  return problems;
}

export async function remove(project: string, label: string): Promise<Problem[]> {
  const db = await createClient();
  if (typeof label !== "string" || !isProjectId(project) || !(await signedIn(db))) return [{ message: "지울 인터뷰를 찾지 못했어요. 화면을 새로 고쳐 보세요." }];
  // 발언과 그 발언을 가리키는 근거는 DB의 on delete cascade로 함께 지워진다
  const { error } = await db.from("transcripts").delete().eq("project_id", project).eq("participant_label", label);
  if (error) console.error("인터뷰 삭제 실패:", error.code, error.message);
  revalidatePath("/", "layout");
  return error ? [{ message: "지우지 못했어요. 잠시 뒤 다시 시도해 주세요." }] : [];
}

// 새로 시작하기(개발용): 지금 사용자를 내보내 빈 작업 공간으로 돌아간다. 성공하면 true.
export async function startOver(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false; // 개발용: 배포에서는 화면에 버튼이 없고, 직접 호출해도 아무 일도 하지 않는다
  const ok = await signOut();
  revalidatePath("/", "layout");
  return ok;
}
