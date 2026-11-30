"use server";

import { revalidatePath } from "next/cache";
import { ensureUser } from "@/lib/auth";
import { cleanProject } from "@/lib/project";
import { createProject } from "@/lib/store";

// 성공하면 null, 실패하면 사용자에게 보여 줄 문구. 화면이 보낸 값은 믿지 않고 다시 검사한다.
export async function create(raw: unknown): Promise<string | null> {
  const cleaned = cleanProject(raw);
  if (!cleaned.ok) return cleaned.message; // 입력이 틀리면 사용자(익명)도 만들지 않는다
  const db = await ensureUser();
  if (!db) return "프로젝트를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  const failed = await createProject(db, cleaned.project);
  if (!failed) revalidatePath("/projects");
  return failed;
}
