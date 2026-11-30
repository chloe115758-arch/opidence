"use client";

import { useRef, type ReactNode } from "react";
import { saveEdit } from "@/app/projects/[id]/actions";
import { toast } from "./ui";

// 제목 옆의 ⓘ 단추. 누르면 설명 창이 뜬다. 브라우저의 <dialog>를 써서 Esc로 닫히고 포커스가 창 안에 머문다.
export function InfoModal({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="info-btn tap" aria-label={label} title={label} onClick={() => ref.current?.showModal()}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.5v.5" />
        </svg>
      </button>
      {/* 바깥(어두운 부분)을 눌러도 닫힌다 */}
      <dialog ref={ref} className="modal" aria-label={title} onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="flex flex-col gap-3.5">
          <b style={{ fontSize: 16 }}>{title}</b>
          {children}
          <div className="acts">
            <button type="button" className="btn sm" onClick={() => ref.current?.close()}>
              닫기
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

// 보드에서 고른 코드 하나만 이름을 고친다. 서버는 글자만 받는다(saveEdit → mergeEdit): 보내지 않은 코드와 테마, 발언 번호는 그대로 남는다.
export function CodeRename({ project, index, name }: { project: string; index: number; name: string }) {
  const onClick = async () => {
    const next = window.prompt("코드 이름을 고쳐 주세요.", name)?.trim();
    if (!next || next === name) return; // 취소했거나, 비웠거나, 그대로
    const codes: ({ name: string } | null)[] = Array(index).fill(null);
    codes[index] = { name: next };
    const failed = await saveEdit(project, "insights", { codes }).catch(() => "연결이 끊겨서 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
    toast(failed ?? "코드 이름을 바꿨어요", { alert: !!failed });
  };
  return (
    <button type="button" className="link tap flex-none" aria-label={`${name} 코드 이름 수정`} onClick={onClick}>
      수정
    </button>
  );
}
