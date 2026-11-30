import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EvidenceLine, Quotes } from "@/components/Evidence";
import { gate } from "@/components/Gate";
import { EmptyCard, PageHead } from "@/components/Page";
import { MakeOne } from "@/components/MakeOne";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { getState } from "@/lib/pipeline";
import { evidenceOf, type Bodies, type Evidence, type Kind } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ method?: string }> };
const METHODS = [
  { key: "goal", kind: "persona_goal", label: "목표 기반 (Cooper)", desc: "목표 기반: 사용자가 이루려는 목표를 중심으로 인물을 그려요." },
  { key: "beh", kind: "persona_behavior", label: "행동 아키타입", desc: "행동 아키타입: 나이나 직업 같은 인구 정보 없이, 행동·니즈·목표·힘든 점으로 유형을 그려요." },
  { key: "jtbd", kind: "persona_jtbd", label: "JTBD (잡 스토리)", desc: "JTBD: 사람 대신 상황과 해내고 싶은 일로 정리해요." },
] as const;

// 페르소나: 같은 인터뷰를 세 가지 방법으로 정리한다. 목표 기반은 [정리 시작]이 만들고, 나머지 둘은 이 화면에서 따로 만든다.
export default function Personas({ params, searchParams }: Props) {
  return (
    <>
      <PageHead title="페르소나" sub="같은 인터뷰를 세 가지 방법으로 정리해요. 방법을 바꿔 비교해 보세요." />
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// 근거 줄 + 근거 참가자의 인터뷰이 정보. 인구 정보(나이대·직업)는 AI가 만들지 않고 사람이 올린 인터뷰의 머리말에서만 가져온다.
// 원문 대조를 통과한 근거 발언이 하나도 없으면 "추측"으로 표시한다(AI 퍼소나가 근거 없는 추측을 되풀이하는 것을 막는 장치).
function Who({ evidence, metas }: { evidence: Evidence; metas: Map<string, string> }) {
  if (evidence.verified.length === 0)
    return (
      <div className="flex flex-col gap-1">
        <span className="pill p-warn self-start">추측</span>
        <span className="small" style={{ color: "var(--warn)" }}>
          이 인물을 받치는 근거 발언을 원문에서 찾지 못했어요. 그대로 믿지 말고 인터뷰에서 확인해 주세요.
        </span>
      </div>
    );
  return (
    <div className="flex flex-col gap-1">
      <EvidenceLine evidence={evidence} />
      <details className="group">
        <summary className="link cursor-pointer list-none">
          <span className="group-open:hidden">근거 참가자의 인터뷰이 정보 보기 ▾</span>
          <span className="hidden group-open:inline">접기 ▴</span>
        </summary>
        <div className="mt-1 flex flex-col gap-1">
          {evidence.participants.map((label) => (
            <span key={label} className="small muted break-words">
              참가자 {label} · {metas.get(label) || "인터뷰이 정보 없음"}
            </span>
          ))}
          <span className="small muted">올린 인터뷰에 사람이 적은 정보예요. AI가 지어낸 것이 아니에요.</span>
        </div>
      </details>
    </div>
  );
}

const List = ({ title, items }: { title: string; items?: string[] }) =>
  !!items && items.length > 0 && (
    <>
      <b className="s13 muted">{title}</b>
      {items.map((s, i) => (
        <span key={i} className="break-words">
          •  {s}
        </span>
      ))}
    </>
  );

async function Body({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "persona_goal", "페르소나는");
  if (blocked) return blocked;
  const { method: wanted } = await searchParams;
  const method = METHODS.find((m) => m.key === wanted) ?? METHODS[0];
  const kind: Kind = method.kind;
  const stored = state.results[kind];
  const base = `/projects/${id}/personas`;
  const metas = new Map(state.transcripts.map((t) => [t.label, t.meta]));
  const cols = (n: number) => `grid gap-6 ${n > 2 ? "min-[961px]:grid-cols-3" : "min-[961px]:grid-cols-2"}`;

  return (
    <>
      <div className="tabs">
        {METHODS.map((m) => (
          <Link key={m.key} href={m.key === "goal" ? base : `${base}?method=${m.key}`} className="chip" aria-current={m.key === method.key ? "page" : undefined}>
            {m.label}
          </Link>
        ))}
      </div>
      <span className="s13 muted">{method.desc} 실제 사람이 아니라 인터뷰를 바탕으로 정리한 가상 인물이에요. 나이대·직업 같은 인구 정보는 AI가 쓰지 않고, 올린 인터뷰의 인터뷰이 정보만 그대로 보여 줘요.</span>

      {!stored ? (
        <EmptyCard ill="logo" title={`아직 ${method.label}으로 정리하지 않았어요`} desc="이 방법은 [정리 시작]에 들어 있지 않아요. 필요할 때 여기서 만들어요. 보통 15~30초 걸려요." extra={<MakeOne project={id} kind={kind} />} />
      ) : (
        <ResultBar project={id} kind={kind} body={stored.body} edited={stored.edited} hasPrevious={stored.hasPrevious} {...state.status(kind)}>
          {kind === "persona_goal" && (
            <div className={cols((stored.body as Bodies["persona_goal"]).items.length)}>
              {(stored.body as Bodies["persona_goal"]).items.map((p, i) => {
                const evidence = evidenceOf(p.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    <div className="card-h">
                      <h2 style={{ fontSize: 18 }} className="break-words">
                        {p.name}
                      </h2>
                    </div>
                    <Who evidence={evidence} metas={metas} />
                    {p.summary && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{p.summary}</p>}
                    <div className="flex flex-col gap-2">
                      <List title="목표" items={p.goals} />
                      <List title="불편" items={p.pains} />
                      <List title="행동" items={p.behaviors} />
                    </div>
                    {evidence.verified.length > 0 && <b className="s13 muted">대표 인용</b>}
                    <Quotes project={id} evidence={evidence} max={1} />
                  </section>
                );
              })}
            </div>
          )}
          {kind === "persona_behavior" && (
            <div className={cols((stored.body as Bodies["persona_behavior"]).items.length)}>
              {(stored.body as Bodies["persona_behavior"]).items.map((p, i) => {
                const evidence = evidenceOf(p.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    <div className="card-h">
                      <h2 style={{ fontSize: 18 }} className="break-words">
                        {p.name}
                      </h2>
                    </div>
                    <Who evidence={evidence} metas={metas} />
                    {p.summary && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{p.summary}</p>}
                    <div className="flex flex-col gap-2">
                      <List title="니즈" items={p.needs} />
                      <List title="목표" items={p.goals} />
                      <List title="힘든 점" items={p.pains} />
                      {/* 예전 "행동 변수" 결과에만 있는 정도 눈금 */}
                      {(p.scales ?? []).map((s, k) => (
                        <div key={k} className="row">
                          <span className="blab break-words">{s.label}</span>
                          <span className="persona-scale" role="img" aria-label={`${s.label} 5단계 중 ${s.level}`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <i key={n} className={n <= s.level ? "on" : ""} />
                            ))}
                          </span>
                        </div>
                      ))}
                      <List title="행동" items={p.behaviors} />
                    </div>
                    {evidence.verified.length > 0 && <b className="s13 muted">대표 인용</b>}
                    <Quotes project={id} evidence={evidence} max={1} />
                  </section>
                );
              })}
            </div>
          )}
          {kind === "persona_jtbd" && (
            <div className={cols((stored.body as Bodies["persona_jtbd"]).items.length)}>
              {(stored.body as Bodies["persona_jtbd"]).items.map((j, i) => {
                const evidence = evidenceOf(j.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    <div className="card-h">
                      <h2 style={{ fontSize: 18 }} className="break-words">
                        {j.title}
                      </h2>
                    </div>
                    <Who evidence={evidence} metas={metas} />
                    <p className="m-0 break-words" style={{ fontWeight: 500 }}>
                      {j.summary}
                    </p>
                    {evidence.verified.length > 0 && <b className="s13 muted">대표 인용</b>}
                    <Quotes project={id} evidence={evidence} max={1} />
                  </section>
                );
              })}
            </div>
          )}
          <Link href={`/projects/${id}/features`} className="link self-start">
            아이디어·컨셉으로 가기 →
          </Link>
        </ResultBar>
      )}
    </>
  );
}
