"use server";

import { revalidatePath } from "next/cache";
import { ensureUser } from "@/lib/auth";
import { cleanProject, isProjectId } from "@/lib/project";
import { createProject, updateProject } from "@/lib/store";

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
