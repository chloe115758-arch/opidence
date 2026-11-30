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
import { evidenceOf, type Bodies, type Kind } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ method?: string }> };
const METHODS = [
  { key: "goal", kind: "persona_goal", label: "목표 기반 (Cooper)", desc: "목표 기반: 사용자가 이루려는 목표를 중심으로 인물을 그려요." },
  { key: "beh", kind: "persona_behavior", label: "행동 변수 기반", desc: "행동 변수 기반: 이용 빈도, 앱에 기대는 정도처럼 행동의 정도로 사람을 나눠요." },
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

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length > 0 && (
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
      <span className="s13 muted">{method.desc} 실제 사람이 아니라 인터뷰를 바탕으로 정리한 가상 인물이에요.</span>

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
                    <EvidenceLine evidence={evidence} />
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
                    <EvidenceLine evidence={evidence} />
                    {p.summary && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{p.summary}</p>}
                    <div className="flex flex-col gap-2">
                      {p.scales.map((s, k) => (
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
                    <EvidenceLine evidence={evidence} />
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
            기능 도출로 가기 →
          </Link>
        </ResultBar>
      )}
    </>
  );
}
