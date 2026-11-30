"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ThemeType } from "@/lib/results";
import { TypePill } from "./ThemeType";

// 어피니티 보드: 테마마다 세로 열, 코드마다 포스트잇. 포스트잇을 누르면 그 코드의 원문 인용과 이름 고치기 단추가 보드 아래에 펼쳐진다.
// 포스트잇은 단추라 Tab으로 닿고 Enter·Space로 열린다. 끌어서 옮기기와 새로 붙이기는 없다.
export type BoardNote = { key: string; name: string; participants: number; quotes: ReactNode; edit?: ReactNode }; // edit: 이 코드의 이름을 고치는 단추
export type BoardColumn = { title: string; type?: ThemeType; participants: number; color: number; notes: BoardNote[] };

export function Board({ columns }: { columns: BoardColumn[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const current = columns.flatMap((c) => c.notes.map((n) => ({ ...n, theme: c.title, color: c.color }))).find((n) => n.key === open);

  // 열면 인용이 있는 곳으로 화면과 포커스를 옮긴다(좁은 화면에서는 보드가 길어 아래가 안 보인다).
  useEffect(() => {
    if (!open) return;
    panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    panel.current?.focus({ preventScroll: true });
  }, [open]);

  const close = () => {
    const key = open;
    setOpen(null);
    if (key) document.getElementById(`note-${key}`)?.focus(); // 누른 포스트잇으로 돌아간다
  };

  return (
    <>
      <div className="board" role="group" aria-label="어피니티 보드: 테마마다 한 열, 코드마다 포스트잇 하나">
        {columns.map((col, i) => (
          <section key={i} className="board-col" aria-label={`${col.title}, 참가자 ${col.participants}명, 코드 ${col.notes.length}개`}>
            <header>
              <b className="break-words">{col.title}</b>
              <span className="self-start">
                <TypePill type={col.type} />
              </span>
              <span className="small muted">
                참가자 {col.participants}명 · 코드 {col.notes.length}개
              </span>
            </header>
            <div className="board-notes">
              {col.notes.map((n) => (
                <button
                  key={n.key}
                  id={`note-${n.key}`}
                  type="button"
                  className={`note note-${col.color}`}
                  aria-expanded={open === n.key}
                  aria-controls="board-panel"
                  onClick={() => setOpen(open === n.key ? null : n.key)}
                >
                  <span className="break-words">{n.name}</span>
                  <span className="small">참가자 {n.participants}명</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section id="board-panel" ref={panel} tabIndex={-1} className="card" aria-live="polite" aria-label="고른 코드의 원문 인용" style={{ scrollMarginTop: 80, scrollMarginBottom: 16 }}>
        {current ? (
          <>
            <div className="card-h">
              <h2 className="min-w-0">
                <span className={`note-dot note-${current.color}`} aria-hidden="true" />
                <span className="break-words">{current.name}</span>
              </h2>
              <span className="acts items-center">
                {current.edit}
                <button type="button" className="link tap" onClick={close}>
                  닫기
                </button>
              </span>
            </div>
            <span className="s13 muted">
              {current.theme} · 참가자 {current.participants}명
            </span>
            {current.quotes}
          </>
        ) : (
          <span className="s13 muted">포스트잇을 누르면 그 코드의 원문 인용이 여기에 펼쳐져요.</span>
        )}
      </section>
    </>
  );
}
