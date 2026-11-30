"use client";

import { useTransition } from "react";
import { remove, rename } from "@/app/projects/actions";
import { toast } from "./ui";

// 프로젝트 목록 카드의 삭제 단추. 되돌릴 수 없으므로 무엇이 지워지는지 알리고 확인받는다.
export function DeleteProject({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const onClick = () => {
    if (!window.confirm(`"${name}" 프로젝트를 삭제할까요? 올린 인터뷰와 정리한 결과가 모두 지워지고 되돌릴 수 없어요.`)) return;
    start(async () => {
      const failed = await remove(id).catch(() => "연결이 끊겨서 삭제하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
      if (failed) toast(failed, { alert: true });
      else toast("프로젝트를 삭제했어요");
    });
  };
  return (
    <button type="button" className="pdel" disabled={pending} aria-label={`${name} 프로젝트 삭제`} title="프로젝트 삭제" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
    </button>
  );
}

// 프로젝트 목록 카드의 이름 고치기 단추. 이름만 바꾼다(목적과 가설은 프로젝트 홈에서 고친다).
export function RenameProject({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const onClick = () => {
    const next = window.prompt("프로젝트 이름을 고쳐 주세요.", name)?.trim();
    if (next === undefined || next === name) return; // 취소했거나 그대로
    start(async () => {
      const failed = await rename(id, next).catch(() => "연결이 끊겨서 이름을 바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
      if (failed) toast(failed, { alert: true });
      else toast("이름을 바꿨어요");
    });
  };
  return (
    <button type="button" className="pdel pedit" style={{ right: 50 }} disabled={pending} aria-label={`${name} 프로젝트 이름 고치기`} title="이름 고치기" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
      </svg>
    </button>
  );
}
