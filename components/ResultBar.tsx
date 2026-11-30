"use client";

import { useState, useTransition, type ReactNode } from "react";
import { restorePrevious, saveEdit } from "@/app/projects/[id]/actions";
import { KIND_OBJECT, THEME_LABEL, VERDICT_LABEL, type Kind, type Status } from "@/lib/results";
import { useElapsed, useJobs } from "./Jobs";
import { Banner, Button, toast } from "./ui";

// 모든 AI 결과의 공통 틀: [다시 만들기] [수정], 낡음 표시, 그 자리에서 고치기([저장] [취소]).
// children은 결과를 보여 주는 화면이다. [수정]을 누르면 그 자리에 고치는 칸이 대신 나온다.
// 고칠 수 있는 것은 글자뿐이다(서버도 글자만 받는다). 발언 번호와 인용은 고칠 수 없다. 가설 판정 값만 예외다.

const LABEL: Record<string, string> = {
  label: "항목", needs: "니즈", text: "아이디어", opportunity: "기회영역", hmw: "해결할 질문", features: "핵심 기능", areas: "해결할 질문", concepts: "컨셉", type: "종류", strength: "지켜야 할 강점", title: "제목", summary: "요약", name: "이름", goals: "목표", pains: "불편", behaviors: "행동", reason: "이유",
  problem: "문제 정의", insights: "핵심 인사이트", proposals: "제안", limits: "한계", mvp: "MVP 추천 기능", nice: "하면 좋은 기능", items: "",
};
// 사람이 글로 고치지 않는 것. 정해진 값(범위, 태그, 투표, 고르기)은 전용 단추로 고치고, 번호와 소속은 고칠 수 없다.
const HIDDEN = new Set(["ids", "support", "counter", "mixed", "verdict", "scope", "tag", "votes", "pick", "mine", "area", "themes", "theme", "know", "draft", "stars", "opportunity", "mvp", "nice", "scene"]);
const STALE: Record<string, string> = {
  interviews: "인터뷰가 바뀌었어요.",
  hypotheses: "가설이 바뀌었어요.",
  upstream: "앞 단계의 결과가 바뀌었어요.",
  old: "새 방식이 생기기 전에 만든 결과예요.",
};

type Json = string | number | Json[] | { [key: string]: Json };
const isList = (v: Json): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

// body의 모양을 따라 고치는 칸을 그린다. 글자는 입력칸, 글자 목록은 한 줄에 하나씩 쓰는 칸, 항목 목록은 항목마다 묶음.
function Fields({ value, path, onChange, disabled, labels }: { value: Json; path: string; onChange: (next: Json) => void; disabled: boolean; labels: Record<string, string> }) {
  const LABEL = labels;
  if (typeof value === "number") return null; // 숫자(행동 변수의 정도)는 고치지 않는다
  // 번호 목록(컨셉이 가리키는 아이디어 번호)은 고치지 않는다. 비어 있어도 글자 목록으로 보지 않는다.
  if (Array.isArray(value) && path.endsWith(".ideas") && !value.some((x) => x && typeof x === "object")) return null;
  // 테마 종류는 글자를 쓰지 않고 정해진 세 값에서 고른다(서버도 세 값만 받는다).
  if (typeof value === "string" && path.endsWith(".type"))
    return (
      <div className="field">
        <label htmlFor={path}>{LABEL.type ?? "종류"}</label>
        <select id={path} className="w-full rounded-lg border border-line bg-surface font-medium" style={{ padding: "8px 12px" }} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          {Object.entries(THEME_LABEL).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </div>
    );
  if (typeof value === "string" || isList(value)) {
    const key = path.split(".").pop()!;
    const list = isList(value);
    const text = list ? value.join("\n") : value;
    const long = list || key === "summary" || key === "reason" || key === "problem";
    return (
      <div className="field">
        <label htmlFor={path}>
          {LABEL[key] ?? key}
          {list && " (한 줄에 하나씩)"}
        </label>
        {long ? (
          <textarea id={path} rows={list ? Math.max(3, value.length + 1) : 2} value={text} disabled={disabled} onChange={(e) => onChange(list ? e.target.value.split("\n") : e.target.value)} />
        ) : (
          <input id={path} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        )}
      </div>
    );
  }
  if (Array.isArray(value))
    return (
      <>
        {value.map((item, i) => {
          const o = item as { [key: string]: Json };
          const legend = [o.title, o.name, o.text].find((x) => typeof x === "string" && x) as string | undefined;
          return (
            <fieldset key={i} className="spk m-0 min-w-0 border-0">
              <legend className="sr-only">{legend ?? `${i + 1}번째 항목`}</legend>
              {/* 가설 문장은 여기서 고치지 않는다(홈의 목적·가설 고치기에서 고친다) */}
              {typeof o.text === "string" && <b className="break-words">{o.text}</b>}
              <Fields value={item} path={`${path}.${i}`} disabled={disabled} labels={labels} onChange={(next) => onChange(value.map((x, j) => (j === i ? next : x)))} />
            </fieldset>
          );
        })}
      </>
    );
  return (
    <>
      {"support" in value && (
        <div className="field">
          <label htmlFor={`${path}.verdict`}>판정</label>
          <select
            id={`${path}.verdict`}
            className="w-full rounded-lg border border-line bg-surface font-medium"
            style={{ padding: "8px 12px" }}
            value={typeof value.verdict === "string" ? value.verdict : "auto"}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, verdict: e.target.value })}
          >
            <option value="auto">근거의 참가자 수로 정하기(자동)</option>
            {Object.entries(VERDICT_LABEL).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      {Object.entries(value)
        .filter(([k]) => !HIDDEN.has(k) && !(k === "text" && "support" in value))
        // DB(jsonb)는 열쇠 순서를 지키지 않는다. 테마(items)를 코드(codes)보다 먼저 보여 준다.
        .sort(([x], [y]) => Number(y === "items") - Number(x === "items"))
        .map(([k, v]) => (
          <div key={k} className="flex min-w-0 flex-col gap-3.5">
            {Array.isArray(v) && !isList(v) && LABEL[k] && <b className="s13 muted">{LABEL[k]}</b>}
            <Fields value={v} path={`${path}.${k}`} disabled={disabled} labels={labels} onChange={(next) => onChange({ ...value, [k]: next })} />
          </div>
        ))}
    </>
  );
}

export function ResultBar({
  project,
  kind,
  body,
  edited,
  status,
  reason,
  title,
  hasPrevious,
  labels,
  note,
  only,
  children,
}: {
  project: string;
  kind: Kind;
  body: unknown;
  edited: boolean;
  status: Status;
  reason?: string;
  title?: string; // 머리줄 왼쪽에 쓸 제목. 없으면 버튼만 오른쪽에 둔다
  hasPrevious?: boolean; // 다시 만들기 직전의 내용이 있는가(되돌리기)
  labels?: Record<string, string>; // 고치는 칸의 이름을 이 결과에 맞게 바꾼다(예: title → 테마 이름)
  note?: string; // 고치는 화면 맨 위의 안내
  only?: string[]; // 결과의 이 부분만 고친다(예: ["concepts"]). 나머지는 보내지 않아 그대로 남는다
  children: ReactNode;
}) {
  const [draft, setDraft] = useState<Json | null>(null); // null이 아니면 고치는 중
  const [problem, setProblem] = useState<{ message: string; retry: boolean } | null>(null);
  const [saving, startSaving] = useTransition();
  // 다시 만들기는 공통 틀(components/Jobs.tsx)이 실행한다: 다른 메뉴로 가도 계속되고, 끝나거나 실패하면 토스트로 알린다.
  const { job, busy, start } = useJobs();
  const making = !!job?.kinds.includes(kind); // 이 결과를 지금 만들고 있다([정리 시작]이 도는 중이어도 그렇다)
  const seconds = useElapsed(making ? job?.startedAt : undefined);
  const name = KIND_OBJECT[kind];

  const make = () => start(project, "one", [kind]);
  // 사람이 고친 내용이 있으면 덮어쓰기 전에 확인받는다(D-08).
  const remake = () => {
    if (edited && !window.confirm(`직접 고친 내용이 있어요. 다시 만들면 고친 내용이 사라지고 AI가 새로 만들어요. ${name} 다시 만들까요?`)) return;
    make();
  };
  const restore = () => {
    if (!window.confirm("다시 만들기 직전의 내용으로 되돌려요. 지금 내용은 한 번 더 되돌리면 돌아와요. 되돌릴까요?")) return;
    startSaving(async () => {
      const failed = await restorePrevious(project, kind).catch(() => "연결이 끊겨서 되돌리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      if (failed) setProblem({ message: failed, retry: false });
      else toast("이전 내용으로 되돌렸어요");
    });
  };
  const save = () => {
    setProblem(null);
    startSaving(async () => {
      try {
        const failed = await saveEdit(project, kind, draft);
        if (failed) return setProblem({ message: failed, retry: false });
        setDraft(null);
        toast("저장했어요");
      } catch {
        setProblem({ message: "연결이 끊겨서 저장하지 못했어요. 고친 내용은 화면에 그대로 있어요. 인터넷 연결을 확인하고 다시 저장해 주세요.", retry: false });
      }
    });
  };

  return (
    <>
      {status === "stale" && !making && (
        <Banner>
          <span className="row flex-wrap">
            <span className="grow">
              {STALE[reason ?? "upstream"]} {name} 다시 만들어야 해요.
            </span>
            <Button small disabled={busy} onClick={remake}>
              다시 만들기
            </Button>
          </span>
        </Banner>
      )}
      <div className="card-h">
        {title ? <h2>{title}</h2> : <span />}
        <div className="acts items-center">
          {edited && !draft && <span className="small muted">직접 고친 내용이 있어요</span>}
          {draft ? (
            <>
              <Button small loading={saving} onClick={save}>
                저장
              </Button>
              <Button small variant="sec" disabled={saving} onClick={() => (setDraft(null), setProblem(null))}>
                취소
              </Button>
            </>
          ) : (
            <>
              <button type="button" className="link tap" disabled={busy} title={busy && !making ? "다른 작업이 끝난 뒤에 다시 만들 수 있어요" : undefined} onClick={remake}>
                {making ? (
                  <>
                    <span className="spin mr-1" aria-hidden="true" />
                    만드는 중
                  </>
                ) : (
                  "다시 만들기"
                )}
              </button>
              {hasPrevious && (
                <button type="button" className="link tap" disabled={making || saving} onClick={restore}>
                  이전으로 되돌리기
                </button>
              )}
              <button type="button" className="link tap" disabled={making} onClick={() => setDraft((only ? Object.fromEntries(Object.entries(body as Record<string, Json>).filter(([k]) => only.includes(k))) : structuredClone(body)) as Json)}>
                수정
              </button>
            </>
          )}
        </div>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {making && (
          <Banner info>
            <span className="s13">
              {name} 다시 만들고 있어요. 다른 메뉴를 봐도 계속돼요. <span aria-hidden="true">· {seconds}초 지남</span>
            </span>
          </Banner>
        )}
        {problem && !making && (
          <div className="flex flex-col items-start gap-2">
            <Banner alert>
              <span className="s13">{problem.message}</span>
            </Banner>

          </div>
        )}
      </div>
      {draft ? (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <span className="small muted">{note ?? "글자만 고칠 수 있어요. 근거로 붙은 인용은 원문 그대로라 바뀌지 않아요."}</span>
          <Fields value={draft} path={kind} disabled={saving} labels={{ ...LABEL, ...labels }} onChange={setDraft} />
        </form>
      ) : (
        children
      )}
    </>
  );
}
