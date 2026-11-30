"use client";

import { useState, useTransition } from "react";
import { addFeature, moveFeature } from "@/app/projects/[id]/actions";
import { toast } from "./ui";

// MVP 추천 기능의 순서를 바꾸는 ↑ ↓ 버튼(키보드로 누를 수 있다. 끌어서 바꾸기는 만들지 않았다).
export function MoveButtons({ project, index, count }: { project: string; index: number; count: number }) {
  const [pending, start] = useTransition();
  const move = (dir: -1 | 1) =>
    start(async () => {
      const failed = await moveFeature(project, index, dir).catch(() => "연결이 끊겨서 순서를 바꾸지 못했어요.");
      toast(failed ?? "순서를 바꿨어요");
    });
  return (
    <div className="acts flex-none">
      <button type="button" className="btn sec sm" aria-label={`${index + 1}번 기능을 위로`} disabled={pending || index === 0} onClick={() => move(-1)}>
        ↑
      </button>
      <button type="button" className="btn sec sm" aria-label={`${index + 1}번 기능을 아래로`} disabled={pending || index === count - 1} onClick={() => move(1)}>
        ↓
      </button>
    </div>
  );
}

// 하면 좋은 기능을 직접 추가한다. 직접 추가한 기능에는 근거가 붙지 않는다.
export function AddFeature({ project }: { project: string }) {
  const [title, setTitle] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="row"
      style={{ marginTop: 4 }}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const failed = await addFeature(project, title).catch(() => "연결이 끊겨서 추가하지 못했어요.");
          if (!failed) setTitle("");
          toast(failed ?? "추가했어요");
        });
      }}
    >
      <input
        aria-label="추가할 기능"
        value={title}
        maxLength={60}
        disabled={pending}
        placeholder="기능을 직접 추가해요"
        onChange={(e) => setTitle(e.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-line bg-surface focus:border-accent focus:shadow-[0_0_0_1px_var(--acc)] focus:outline-none"
        style={{ padding: "8px 12px" }}
      />
      <button className="btn sec sm" disabled={pending || !title.trim()}>
        + 직접 추가
      </button>
    </form>
  );
}
