import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";

// 로그인 방식은 이 파일에서만 정한다(D-22). 지금은 익명 로그인이고, 구글로 바꿀 때는 ensureUser만 고친다.
// (proxy.ts의 getClaims는 로그인이 아니라 만료된 세션을 갱신하는 일이라 그대로 둔다.)

// 로그인한 요청인가. 로그인하지 않은 요청은 테이블 권한이 없어 조회가 오류가 되므로, 읽기 전에 확인해 빈 화면으로 보여 준다.
export const signedIn = async (db: SupabaseClient) => !!(await db.auth.getClaims()).data;

// 저장하기 직전에 부른다. 세션이 없으면 익명 사용자를 만든다. 로그인 화면은 없다. 실패하면 null.
export async function ensureUser(): Promise<SupabaseClient | null> {
  const db = await createClient();
  if (await signedIn(db)) return db;
  const { error } = await db.auth.signInAnonymously();
  if (error) console.error("익명 로그인 실패:", error.code, error.message);
  return error ? null : db;
}

// 지금 사용자를 내보낸다. 익명 사용자는 다시 로그인할 수 없으므로, 올려 둔 데이터는 DB에 남지만 이 브라우저에서 다시 볼 수 없다.
// 다음에 저장할 때 ensureUser가 새 사용자를 만든다. 성공하면 true.
export async function signOut(): Promise<boolean> {
  const db = await createClient();
  const { error } = await db.auth.signOut();
  if (error) console.error("로그아웃 실패:", error.code, error.message);
  return !error;
}
