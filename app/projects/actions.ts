"use server";

import { revalidatePath } from "next/cache";
import { ensureUser } from "@/lib/auth";
import { MAX_NAME, cleanProject, isProjectId } from "@/lib/project";
import { createProject, deleteProject, renameProject, updateProject } from "@/lib/store";

// 화면이 보낸 값은 믿지 않고 다시 검사한다. 성공하면 { id }, 실패하면 사용자에게 보여 줄 문구({ message }).
export type SaveProjectResult = { id: string } | { message: string };

export async function create(raw: unknown): Promise<SaveProjectResult> {
  const cleaned = cleanProject(raw);
  if (!cleaned.ok) return { message: cleaned.message }; // 입력이 틀리면 사용자(익명)도 만들지 않는다
  const db = await ensureUser();
  if (!db) return { message: "프로젝트를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  const result = await createProject(db, cleaned.project);
  if ("id" in result) revalidatePath("/projects");
  return result;
}

export async function update(id: string, raw: unknown): Promise<SaveProjectResult> {
  const cleaned = cleanProject(raw);
  if (!cleaned.ok) return { message: cleaned.message };
  const db = await ensureUser();
  if (!db || !isProjectId(id)) return { message: "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  const failed = await updateProject(db, id, cleaned.project);
  if (failed) return { message: failed };
  revalidatePath("/projects", "layout"); // 목록, 홈, 사이드바의 프로젝트 이름
  return { id };
}

// 프로젝트를 지운다. 인터뷰·가설·결과가 함께 지워진다(DB의 on delete cascade). 만들기 기록(result_runs)은 남아 하루 횟수가 되돌아가지 않는다.
// 내 프로젝트만 지울 수 있다(RLS). 성공하면 null, 실패하면 보여 줄 문구.
export async function remove(id: string): Promise<string | null> {
  const db = await ensureUser();
  if (!db || !isProjectId(id) || !(await deleteProject(db, id))) return "삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  revalidatePath("/projects", "layout");
  return null;
}

// 프로젝트 목록에서 이름만 바꾼다. 규칙은 프로젝트 만들기와 같다(필수, 60자까지). 성공하면 null, 실패하면 보여 줄 문구.
export async function rename(id: string, raw: unknown): Promise<string | null> {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) return "프로젝트 이름을 써 주세요.";
  if (name.length > MAX_NAME) return `프로젝트 이름은 ${MAX_NAME}자까지 쓸 수 있어요. 지금은 ${name.length}자예요.`;
  const db = await ensureUser();
  if (!db || !isProjectId(id) || !(await renameProject(db, id, name))) return "이름을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  revalidatePath("/projects", "layout"); // 목록, 홈, 사이드바의 프로젝트 이름
  return null;
}
