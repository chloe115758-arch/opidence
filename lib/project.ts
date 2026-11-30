// 프로젝트 입력 규칙. 화면과 서버가 같은 규칙을 쓴다(서버는 화면이 보낸 값을 믿지 않고 다시 검사한다).
// 길이는 DB 제약(0007: projects.name 60, projects.purpose 120, hypotheses 3개·200자)과 같다.

export const MAX_NAME = 60;
export const MAX_PURPOSE = 120;
export const MAX_HYPOTHESES = 3;
export const MAX_HYPOTHESIS = 200;

export type ProjectInput = { name: string; purpose: string; hypotheses: string[] };

// 이름은 필수, 목적과 가설은 선택(D-01). 빈 가설 칸은 버린다. 오류 문구의 번호는 사용자가 입력한 칸의 번호다.
export function cleanProject(raw: unknown): { ok: true; project: ProjectInput } | { ok: false; message: string } {
  const unreadable = { ok: false as const, message: "입력한 내용을 읽지 못했어요. 화면을 새로 고치고 다시 시도해 주세요." };
  if (typeof raw !== "object" || raw === null) return unreadable;
  const { name, purpose, hypotheses } = raw as Record<string, unknown>;
  if (typeof name !== "string" || typeof purpose !== "string" || !Array.isArray(hypotheses) || hypotheses.some((h) => typeof h !== "string")) return unreadable;

  const n = name.trim();
  const p = purpose.trim();
  if (!n) return { ok: false, message: "프로젝트 이름을 써 주세요." };
  if (n.length > MAX_NAME) return { ok: false, message: `프로젝트 이름은 ${MAX_NAME}자까지 쓸 수 있어요. 지금은 ${n.length}자예요.` };
  if (p.length > MAX_PURPOSE) return { ok: false, message: `리서치 목적은 ${MAX_PURPOSE}자까지 쓸 수 있어요. 지금은 ${p.length}자예요.` };

  const filled = (hypotheses as string[]).map((h, i) => ({ h: h.trim(), n: i + 1 })).filter((x) => x.h);
  if (filled.length > MAX_HYPOTHESES) return { ok: false, message: `가설은 ${MAX_HYPOTHESES}개까지 쓸 수 있어요.` };
  const tooLong = filled.find((x) => x.h.length > MAX_HYPOTHESIS);
  if (tooLong) return { ok: false, message: `${tooLong.n}번째 가설은 ${MAX_HYPOTHESIS}자까지 쓸 수 있어요. 지금은 ${tooLong.h.length}자예요.` };
  return { ok: true, project: { name: n, purpose: p, hypotheses: filled.map((x) => x.h) } };
}

// 주소와 서버 액션이 받은 프로젝트 id가 uuid 모양인지. 아니면 DB에 묻지 않고 "없는 프로젝트"로 본다.
export const isProjectId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
