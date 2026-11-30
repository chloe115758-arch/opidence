"use client";

import { useState, useTransition } from "react";
import { patchIdeas } from "@/app/projects/[id]/actions";
import { CRITERIA, SCOPES, SCOPE_LABEL, TAGS, TAG_LABEL, VOTES, VOTE_MARK, type Scope, type Tag, type Vote } from "@/lib/ideas";
import { useJobs } from "./Jobs";
import { Banner, Button, toast } from "./ui";

// 아이디어·컨셉에서 사람이 하는 것. 누르면 화면이 먼저 바뀌고, 서버에는 정해진 값만 보낸다(lib/ideas.ts의 applyPatch가 다시 검사한다).
const send = async (project: string, patch: unknown) => {
  const failed = await patchIdeas(project, patch).catch(() => "연결이 끊겨서 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  if (failed) toast(failed, { alert: true });
  return !failed;
};

// HMW의 범위: 너무 넓음 / 알맞음 / 너무 좁음. AI가 붙인 값을 사람이 바꾼다. 라디오 단추라 화살표 키로 고른다.
export function ScopePicker({ project, index, value }: { project: string; index: number; value: Scope }) {
  const [scope, setScope] = useState(value);
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">HMW의 범위</legend>
      <div className="tabs">
        {SCOPES.map((s) => (
          <label key={s} className="chip tap-y" style={{ padding: "3px 10px", fontSize: 12 }}>
            <input
              type="radio"
              className="sr-only"
              name={`scope-${index}`}
              checked={scope === s}
              onChange={() => {
                setScope(s);
                send(project, { type: "scope", index, value: s });
              }}
            />
            {SCOPE_LABEL[s]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// "I know this": 디자이너가 직접 쓰는 해석. 비워도 된다. AI는 이 칸을 채우지 않고, 컨셉을 다시 만들 때 재료로 쓴다.
export function KnowField({ project, index, value }: { project: string; index: number; value: string }) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  const [pending, start] = useTransition();
  return (
    <div className="field">
      <label htmlFor={`know-${index}`}>I know this · 내가 아는 것 (선택)</label>
      <textarea id={`know-${index}`} rows={2} maxLength={500} value={text} disabled={pending} placeholder="인터뷰 현장에서 느낀 것, 맥락, 이 테마를 이렇게 읽는 이유를 직접 써 주세요. AI는 이 칸을 채우지 않아요." onChange={(e) => setText(e.target.value)} />
      {text.trim() !== saved.trim() && (
        <div className="acts" style={{ marginTop: 8 }}>
          <Button
            small
            loading={pending}
            onClick={() =>
              start(async () => {
                if (await send(project, { type: "know", index, value: text })) {
                  setSaved(text);
                  toast("저장했어요");
                }
              })
            }
          >
            저장
          </Button>
          <Button small variant="sec" disabled={pending} onClick={() => setText(saved)}>
            취소
          </Button>
        </div>
      )}
    </div>
  );
}

export type IdeaCard = { index: number; text: string; tag: Tag; mine: boolean; votes: Vote[]; pick: boolean };
export type IdeaColumn = { area: number; hmw: string; theme: string; color: number; ideas: IdeaCard[] };

// 아이디어 보드: HMW마다 한 열, 아이디어마다 포스트잇. 포스트잇에서 셀프 투표(4칸에 ○△×)를 하고 [컨셉에 넣기]를 고른다.
// 투표는 사람만 한다(AI가 미리 채우지 않는다). 칸을 누를 때마다 – → ○ → △ → × 순서로 바뀐다.
export function IdeaBoard({ project, columns, draft }: { project: string; columns: IdeaColumn[]; draft: boolean }) {
  const all = columns.flatMap((c) => c.ideas);
  const [votes, setVotes] = useState<Record<number, Vote[]>>(() => Object.fromEntries(all.map((i) => [i.index, i.votes])));
  const [picks, setPicks] = useState<Record<number, boolean>>(() => Object.fromEntries(all.map((i) => [i.index, i.pick])));
  const { busy, start } = useJobs();
  const picked = Object.values(picks).filter(Boolean).length;

  const vote = (index: number, slot: number) => {
    const next = VOTES[(VOTES.indexOf(votes[index][slot]) + 1) % VOTES.length];
    setVotes((v) => ({ ...v, [index]: v[index].map((x, s) => (s === slot ? next : x)) }));
    send(project, { type: "vote", index, slot, value: next });
  };
  const pick = (index: number, value: boolean) => {
    setPicks((p) => ({ ...p, [index]: value }));
    send(project, { type: "pick", index, value });
  };
  const remake = () => {
    if (!window.confirm(`고른 아이디어 ${picked}개와 "I know this"를 재료로 컨셉 3개를 다시 만들어요. 지금 컨셉을 직접 고친 내용이 있으면 사라져요. 계속할까요?`)) return;
    start(project, "one", ["features"], "다시 만들기", "concepts");
  };

  return (
    <>
      <Banner info={!draft}>
        <span className="row flex-wrap">
          <span className="grow s13">
            {draft ? "AI가 고른 초안이에요. 투표 후 다시 만들어 주세요. " : ""}
            아이디어마다 4칸에 ○△×를 누르고, 컨셉에 넣을 것을 골라 주세요. 지금 {picked}개를 골랐어요.
          </span>
          <Button small disabled={busy || picked === 0} title={picked === 0 ? "컨셉에 넣을 아이디어를 하나 이상 골라 주세요" : undefined} onClick={remake}>
            선택한 아이디어로 컨셉 다시 만들기
          </Button>
        </span>
      </Banner>
      <div className="board" role="group" aria-label="아이디어 보드: HMW마다 한 열, 아이디어마다 포스트잇 하나">
        {columns.map((col) => (
          <section key={col.area} className="board-col idea-col" aria-label={col.hmw}>
            <header>
              <b className="break-words">{col.hmw}</b>
              <span className="small muted break-words">
                바탕 테마 · {col.theme} · 아이디어 {col.ideas.length}개
              </span>
            </header>
            <div className="board-notes">
              {col.ideas.map((idea) => (
                <div key={idea.index} className={`note note-${col.color}`} style={{ cursor: "default" }}>
                  <span className="break-words">{idea.text}</span>
                  <span className="flow" style={{ gap: 4 }}>
                    <span className="pill" style={{ background: "var(--surface)", color: "var(--ink)" }}>
                      {TAG_LABEL[idea.tag]}
                    </span>
                    {idea.mine && <span className="small">직접 추가</span>}
                  </span>
                  <span className="votes" role="group" aria-label={`${idea.text} 투표`}>
                    {CRITERIA.map((c, slot) => (
                      <button key={c} type="button" className="vote" aria-label={`${c}: ${votes[idea.index][slot] ? VOTE_MARK[votes[idea.index][slot]] : "아직 안 누름"}. 누르면 바뀌어요`} onClick={() => vote(idea.index, slot)}>
                        <span aria-hidden="true" className="small">
                          {c.replace("현 시스템과의 ", "").replace(" 가치", "").replace(" 잠재력", "")}
                        </span>
                        <b aria-hidden="true">{VOTE_MARK[votes[idea.index][slot]]}</b>
                      </button>
                    ))}
                  </span>
                  <label className="row small" style={{ gap: 6, fontWeight: 600, cursor: "pointer" }}>
                    <input type="checkbox" checked={picks[idea.index]} onChange={(e) => pick(idea.index, e.target.checked)} />
                    컨셉에 넣기
                  </label>
                </div>
              ))}
            </div>
            <AddIdea project={project} area={col.area} />
          </section>
        ))}
      </div>
      <span className="small muted">투표 4칸: {CRITERIA.join(" · ")}. ○가 많은 아이디어가 화면을 새로 열 때 위로 올라가요. 아이디어는 근거 인용 대신 바탕이 된 테마를 보여 줘요.</span>
    </>
  );
}

// 사람이 아이디어를 직접 더한다(도발 태그를 고를 수 있다).
function AddIdea({ project, area }: { project: string; area: number }) {
  const [text, setText] = useState("");
  const [tag, setTag] = useState<Tag>("scamper");
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          if (await send(project, { type: "add", area, text, tag })) {
            setText("");
            toast("아이디어를 추가했어요");
          }
        });
      }}
    >
      <input aria-label="직접 추가할 아이디어" value={text} maxLength={60} disabled={pending} placeholder="아이디어를 직접 추가해요" onChange={(e) => setText(e.target.value)} className="min-w-0 rounded-lg border border-line bg-surface" style={{ padding: "8px 12px" }} />
      <span className="row">
        <select aria-label="도발 태그" value={tag} disabled={pending} onChange={(e) => setTag(e.target.value as Tag)} className="min-w-0 flex-1 rounded-lg border border-line bg-surface" style={{ padding: "6px 8px" }}>
          {TAGS.map((t) => (
            <option key={t} value={t}>
              {TAG_LABEL[t]}
            </option>
          ))}
        </select>
        <button className="btn sec sm" disabled={pending || !text.trim()}>
          + 추가
        </button>
      </span>
    </form>
  );
}
