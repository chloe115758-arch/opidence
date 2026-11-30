"use client";

import { useState, useTransition } from "react";
import { patchIdeas } from "@/app/projects/[id]/actions";
import { MAX_STARS } from "@/lib/ideas";
import { useJobs } from "./Jobs";
import { Banner, Button, toast } from "./ui";

// 아이디어·컨셉에서 사람이 하는 것(★, 내 메모, 아이디어 추가). 누르면 화면이 먼저 바뀌고, 서버에는 정해진 값만 보낸다(lib/ideas.ts의 applyPatch가 다시 검사한다).
const send = async (project: string, patch: unknown) => {
  const failed = await patchIdeas(project, patch).catch(() => "연결이 끊겨서 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  if (failed) toast(failed, { alert: true });
  return !failed;
};

// 내 메모: 사람이 직접 쓰는 해석. 비워도 된다. AI는 이 칸을 채우지 않고, 컨셉을 다시 만들 때 재료로 쓴다.
// 인사이트의 테마 카드에 놓인다. 저장은 아이디어·컨셉 결과의 그 테마 칸(areas[index].know)에 한다. where: 같은 메모가 탭마다 있어 id를 나눈다.
export function ThemeMemo({ project, index, value, where }: { project: string; index: number; value: string; where: string }) {
  const [text, setText] = useState(value);
  const [pending, start] = useTransition();
  const id = `memo-${where}-${index}`;
  return (
    <div className="field">
      <label htmlFor={id}>내 메모 (선택)</label>
      <textarea id={id} rows={2} maxLength={500} value={text} disabled={pending} placeholder="인터뷰 현장에서 느낀 것이나 이 테마를 이렇게 읽는 이유를 적어 두세요. 컨셉을 다시 만들 때 함께 참고해요." onChange={(e) => setText(e.target.value)} />
      {text.trim() !== value.trim() && (
        <div className="acts" style={{ marginTop: 8 }}>
          <Button
            small
            loading={pending}
            onClick={() =>
              start(async () => {
                if (await send(project, { type: "know", index, value: text })) toast("메모를 저장했어요");
              })
            }
          >
            저장
          </Button>
          <Button small variant="sec" disabled={pending} onClick={() => setText(value)}>
            취소
          </Button>
        </div>
      )}
    </div>
  );
}

export type IdeaCard = { index: number; text: string; mine: boolean; star: boolean };
export type IdeaColumn = { area: number; hmw: string; color: number; ideas: IdeaCard[] };
const SHOWN = 5; // 질문마다 처음 보이는 아이디어 수

// 아이디어 전체: 해결할 질문마다 한 열, 아이디어마다 포스트잇. 마음에 드는 것에 ★를 준다(질문마다 3개까지, 안 줘도 된다).
// ★는 사람만 준다(AI가 미리 채우지 않는다). ★를 준 아이디어가 컨셉을 다시 만들 때의 재료다.
export function IdeaBoard({ project, columns }: { project: string; columns: IdeaColumn[] }) {
  const [stars, setStars] = useState<Record<number, boolean>>(() => Object.fromEntries(columns.flatMap((c) => c.ideas).map((i) => [i.index, i.star])));
  const { busy, start } = useJobs();
  const count = Object.values(stars).filter(Boolean).length;

  const star = (col: IdeaColumn, index: number) => {
    const value = !stars[index];
    if (value && col.ideas.filter((i) => stars[i.index]).length >= MAX_STARS) return toast(`한 질문에 ★는 ${MAX_STARS}개까지 줄 수 있어요. 다른 ★를 빼고 다시 눌러 주세요.`, { alert: true });
    setStars((s) => ({ ...s, [index]: value }));
    send(project, { type: "star", index, value }).then((ok) => ok || setStars((s) => ({ ...s, [index]: !value }))); // 저장하지 못하면 되돌린다
  };
  const remake = () => {
    if (!window.confirm(`★를 준 아이디어 ${count}개로 컨셉 3개를 다시 만들어요. 지금 컨셉을 직접 고친 내용이 있으면 사라져요. 계속할까요?`)) return;
    start(project, "one", ["features"], "다시 만들기", "concepts");
  };

  return (
    <>
      <Banner info>
        <span className="row flex-wrap">
          <span className="grow flex flex-col gap-1" style={{ flexBasis: 280 }}>
            <span>마음에 드는 아이디어에 ★를 주면 그걸로 컨셉을 다시 만들 수 있어요.</span>
            <span className="small muted">이용자에게 도움이 되는지, 운영에도 이득인지, 쉽게 만들 수 있는지, 새로운지 떠올리며 골라 보세요.</span>
          </span>
          <span className="flex flex-col items-end gap-1">
            <Button small disabled={busy || count === 0} onClick={remake}>
              ★ 준 아이디어로 컨셉 다시 만들기
            </Button>
            <span className="small muted" aria-live="polite">
              {count === 0 ? "★를 준 아이디어가 없어서 아직 누를 수 없어요." : `★를 ${count}개 줬어요.`}
            </span>
          </span>
        </span>
      </Banner>
      <div className="board" role="group" aria-label="아이디어 전체: 해결할 질문마다 한 열, 아이디어마다 포스트잇 하나">
        {columns.map((col) => (
          <Column key={col.area} project={project} col={col} stars={stars} onStar={(index) => star(col, index)} />
        ))}
      </div>
    </>
  );
}

function Column({ project, col, stars, onStar }: { project: string; col: IdeaColumn; stars: Record<number, boolean>; onStar: (index: number) => void }) {
  const [all, setAll] = useState(false);
  const hidden = col.ideas.length - SHOWN;
  return (
    <section className="board-col idea-col" aria-label={col.hmw}>
      <header>
        <span className="small muted">해결할 질문 · 아이디어 {col.ideas.length}개</span>
        <b className="break-words">{col.hmw}</b>
      </header>
      <div className="board-notes">
        {(all ? col.ideas : col.ideas.slice(0, SHOWN)).map((idea) => (
          <div key={idea.index} className={`note note-${col.color}`} style={{ cursor: "default" }}>
            <span className="break-words">{idea.text}</span>
            <span className="row" style={{ justifyContent: "space-between" }}>
              <span className="small">{idea.mine ? "직접 추가" : ""}</span>
              <button type="button" className="star tap" aria-pressed={!!stars[idea.index]} aria-label={`${idea.text}: ★ ${stars[idea.index] ? "빼기" : "주기"}`} onClick={() => onStar(idea.index)}>
                <span aria-hidden="true">{stars[idea.index] ? "★" : "☆"}</span>
              </button>
            </span>
          </div>
        ))}
      </div>
      {hidden > 0 && (
        <button type="button" className="link tap" style={{ alignSelf: "flex-start" }} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "접기 ▴" : `더 보기 (${hidden}개) ▾`}
        </button>
      )}
      <AddIdea project={project} area={col.area} />
    </section>
  );
}

// 사람이 아이디어를 직접 더한다.
function AddIdea({ project, area }: { project: string; area: number }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          if (await send(project, { type: "add", area, text })) {
            setText("");
            toast("아이디어를 추가했어요");
          }
        });
      }}
    >
      <input aria-label="직접 추가할 아이디어" value={text} maxLength={60} disabled={pending} placeholder="아이디어를 직접 추가해요" onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-surface" style={{ padding: "8px 12px" }} />
      <button className="btn sec sm" disabled={pending || !text.trim()}>
        + 추가
      </button>
    </form>
  );
}
