"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { refreshAfterUpload, upload } from "@/app/actions";
import { SpeakerConfirm } from "@/components/SpeakerConfirm";
import { byName, runBatch, type AskRoles, type BatchInput, type BatchResult } from "@/lib/batch";
import type { Roles } from "@/lib/speakers";
import { describeNotes, MAX_CHARS, TOO_LONG_FACT, parseTranscript, type Problem } from "@/lib/transcript";
import { Banner, Button } from "./ui";

const SHOWN = 10;

const ProblemLines = ({ list }: { list: Problem[] }) => (
  <>
    {list.slice(0, SHOWN).map((p, i) => (
      <span key={i} className="break-words">
        {p.line && <span className="muted small mr-2">{p.line}번째 줄</span>}
        {p.message}
      </span>
    ))}
    {list.length > SHOWN && <span className="muted">외 {list.length - SHOWN}개</span>}
  </>
);

function Problems({ list }: { list: Problem[] }) {
  if (list.length === 0) return null;
  return (
    <div className="mt-3 w-full text-left">
      <Banner alert>
        <b>실행하지 못했어요. 아래 내용을 확인하고 다시 시도해 주세요.</b>
        <span className="mt-1 flex flex-col gap-1">
          <ProblemLines list={list} />
        </span>
      </Banner>
    </div>
  );
}

// 파일을 읽어 batch 입력으로 만든다. 읽지 못했거나 txt가 아니거나 너무 크면 error에 이유를 담는다(그 파일만 실패로 표시한다).
async function read(file: File): Promise<BatchInput> {
  const name = file.name;
  if (!/\.txt$/i.test(name)) return { name, text: "", error: "txt 파일만 올릴 수 있어요. 메모장 등에서 txt로 저장한 파일을 골라 주세요." };
  // 10,000자는 UTF-8로 40KB를 넘지 않는다. 그보다 큰 파일은 읽지 않고 돌려보낸다.
  if (file.size > MAX_CHARS * 4)
    return { name, text: "", error: `파일이 너무 커요. ${TOO_LONG_FACT}` };
  try {
    return { name, text: await file.text() };
  } catch {
    return { name, text: "", error: "파일을 읽지 못했어요. 파일을 다시 골라 주세요." };
  }
}

// 결과 카드(프로토타입의 resultsCard): 맨 위 요약 띠, 실패한 파일(이름·이유), 저장한 파일. 다음 업로드를 시작하기 전까지 남고 닫기로 지운다.
function UploadResult({ outcome, onClose }: { outcome: BatchResult; onClose: () => void }) {
  const close = (
    <button type="button" className="link tap" onClick={onClose}>
      닫기
    </button>
  );
  if (outcome.rejected !== null)
    return (
      <section className="card">
        <div className="card-h">
          <div className="min-w-0 flex-1">
            <Banner alert>
              <span className="font-semibold">{outcome.rejected}</span>
            </Banner>
          </div>
          {close}
        </div>
      </section>
    );

  const saved = outcome.items.filter((x) => x.status === "saved");
  const failed = outcome.items.filter((x) => x.status === "failed");
  const skipped = outcome.items.filter((x) => x.status === "skipped");
  const clean = failed.length === 0 && skipped.length === 0;
  return (
    <section className="card">
      <div className="card-h">
        <div className="min-w-0 flex-1">
          <Banner info={clean} alert={failed.length > 0}>
            <span className="font-semibold">{outcome.summary}</span>
          </Banner>
        </div>
        {close}
      </div>
      {failed.map((f) => (
        <div key={f.name} className="fail">
          <b className="break-all">{f.name}</b>
          {f.status === "failed" && <ProblemLines list={f.problems} />}
        </div>
      ))}
      {skipped.map((f) => (
        <div key={f.name} className="row s13 flex-wrap">
          <span className="break-all">{f.name}</span>
          <span className="muted small">건너뛰었어요. 아무것도 저장하지 않았어요.</span>
        </div>
      ))}
      {saved.map((f) => (
        <div key={f.name} className="row s13 flex-wrap">
          <span className="break-all">
            {f.name} {f.status === "saved" && `→ 참가자 ${f.label} (발언 ${f.utterances}개)`}
          </span>
          {f.status === "saved" && describeNotes(f.notes) && <span className="muted small">{describeNotes(f.notes)}</span>}
        </div>
      ))}
    </section>
  );
}

// 첫 확인 화면에서만, 먼저 저장한 파일과 확인할 파일 수를 알린다.
function confirmNotice({ position, total, savedSoFar }: AskRoles): string | undefined {
  if (position !== 1) return undefined;
  if (savedSoFar > 0) return `역할이 적힌 파일 ${savedSoFar}건을 먼저 저장했어요. 화자를 확인할 파일은 ${total}건이에요.`;
  return total > 1 ? `화자를 확인할 파일은 ${total}건이에요.` : undefined;
}

// 여러 파일을 고르거나 끌어다 놓아 올린다. 정상 파일은 저장하고 나머지는 이유와 함께 알려 준다(규칙: lib/batch.ts).
// empty: 올린 인터뷰가 아직 없다(샘플 불러오기 버튼을 보여 준다). sample: 샘플을 불러오는 서버 액션. guide: [형식 보기]로 펼치는 안내.
// project: 올릴 프로젝트. remaining: 남은 자리(사용자 전체 10건 기준).
export function UploadForm({ project, remaining, empty, sample, guide }: { project: string; remaining: number; empty: boolean; sample: () => Promise<Problem[]>; guide: ReactNode }) {
  const [showGuide, setShowGuide] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<BatchResult | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  // 화자 확인 중인 파일. 사용자가 역할을 고르거나 건너뛰면 resolve로 runBatch에 답을 돌려준다.
  const [asking, setAsking] = useState<{ ask: AskRoles; resolve: (roles: Roles | null) => void } | null>(null);
  const [pending, start] = useTransition();

  function handle(list: FileList | null) {
    const files = list ? [...list].sort(byName) : []; // 파일 이름 순으로 처리하고 보여 준다(브라우저가 주는 순서에 기대지 않는다)
    if (files.length === 0 || pending) return;
    setOutcome(null); // 새 업로드를 시작하면 이전 결과를 지운다. 그 전까지는 남아 있다.
    start(async () => {
      try {
        const inputs = await Promise.all(files.map(read));
        const result = await runBatch(inputs, remaining, {
          parse: (raw, roles) => parseTranscript(raw, "A", roles), // 서버로 보내기 전에 같은 검사를 먼저 한다. 서버도 다시 검사한다.
          save: (text, roles) => upload(project, text, roles),
          askRoles: (ask) =>
            new Promise<Roles | null>((resolve) =>
              setAsking({
                ask,
                resolve: (roles) => {
                  setAsking(null);
                  setProgress({ current: files.length - ask.total + ask.position, total: files.length, name: ask.name });
                  resolve(roles);
                },
              }),
            ),
          onProgress: (current, total, name) => setProgress({ current, total, name }),
        });
        setOutcome(result);
        if (result.rejected === null && result.items.some((x) => x.status === "saved")) await refreshAfterUpload();
      } catch {
        setOutcome({ rejected: "연결이 끊겨서 올리지 못했어요. 인터넷 연결을 확인하고 다시 올려 주세요." });
      } finally {
        setProgress(null);
      }
    });
  }

  return (
    <>
      <div aria-live="polite" style={{ display: "contents" }}>
        {outcome && !pending && <UploadResult outcome={outcome} onClose={() => setOutcome(null)} />}
      </div>
      <section className="card">
        {/* 녹음 올리기는 10단계에서 만든다. 그때까지 칩만 보이고 누를 수 없다 */}
        <div className="tabs">
          <button type="button" className="chip" aria-pressed="true">
            전사본 올리기
          </button>
          <button type="button" className="chip" disabled title="녹음 올리기는 준비 중이에요">
            녹음 올리기
          </button>
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault(); // 이걸 막지 않으면 브라우저가 놓은 파일을 그냥 열어 버린다
            if (!pending) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handle(e.dataTransfer.files);
          }}
          className={`dz ${dragging ? "over" : ""}`}
        >
          {/* 숨긴 파일 입력을 버튼으로 연다 */}
          <input
            ref={input}
            type="file"
            multiple
            accept=".txt,text/plain"
            hidden
            onChange={(e) => {
              handle(e.currentTarget.files);
              e.currentTarget.value = ""; // 같은 파일을 고쳐서 다시 고를 수 있게 한다
            }}
          />
          <span style={{ fontWeight: 500 }}>여기에 txt 파일을 끌어다 놓거나 아래 버튼으로 고르세요</span>
          <span className="small muted">{remaining > 0 ? `${remaining}건 더 올릴 수 있어요` : "더 올릴 자리가 없어요"} · 여러 개를 한꺼번에 올릴 수 있어요</span>
          <div className="acts items-center" style={{ justifyContent: "center" }}>
            <Button loading={pending} onClick={() => input.current?.click()}>
              파일 선택
            </Button>
            {empty && (
              <ActionButton variant="sec" action={sample}>
                샘플 인터뷰 8건 불러오기
              </ActionButton>
            )}
            <button type="button" className="link tap" aria-expanded={showGuide} aria-controls="upload-guide" onClick={() => setShowGuide((v) => !v)}>
              형식 보기
            </button>
          </div>
          {/* display: contents라 비어 있을 때 칸 사이 간격을 차지하지 않는다 */}
          <div aria-live="polite" style={{ display: "contents" }}>
            {pending && !asking && <span className="small muted">{progress ? `${progress.current}/${progress.total} 저장 중 · ${progress.name}` : "파일을 읽는 중…"}</span>}
          </div>
        </div>
        {showGuide && <div id="upload-guide">{guide}</div>}
        {asking && (
          <SpeakerConfirm
            // 파일이 바뀌면 고른 역할이 남지 않게 새로 그린다
            key={asking.ask.name}
            title={asking.ask.name}
            progress={asking.ask.total > 1 ? `${asking.ask.position}/${asking.ask.total}` : undefined}
            notice={confirmNotice(asking.ask)}
            speakers={asking.ask.confirm.speakers}
            defaults={asking.ask.confirm.defaults}
            onSave={(roles) => asking.resolve(roles)}
            onSkip={() => asking.resolve(null)}
          />
        )}
      </section>
    </>
  );
}

// 서버 액션을 실행하는 버튼. 진행 중 표시와 실패 문구를 함께 보여 준다. text는 줄 안의 작은 글자 버튼(지우기)이다.
export function ActionButton({
  action,
  variant = "solid",
  confirm,
  children,
}: {
  action: () => Promise<Problem[]>;
  variant?: "solid" | "sec" | "text";
  confirm?: string;
  children: ReactNode;
}) {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [pending, start] = useTransition();
  const onClick = () => {
    if (confirm && !window.confirm(confirm)) return;
    start(async () => {
      try {
        setProblems(await action());
      } catch {
        setProblems([{ message: "연결이 끊겨서 요청하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요." }]);
      }
    });
  };
  return (
    <>
      {variant === "text" ? (
        <button type="button" className="link tap" style={{ padding: 0 }} disabled={pending} onClick={onClick}>
          {pending ? "지우는 중…" : children}
        </button>
      ) : (
        <Button variant={variant === "sec" ? "sec" : "primary"} loading={pending} onClick={onClick}>
          {children}
        </Button>
      )}
      <Problems list={problems} />
    </>
  );
}
