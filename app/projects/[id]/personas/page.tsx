import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EvidenceLine, Quotes } from "@/components/Evidence";
import { gate } from "@/components/Gate";
import { PageHead } from "@/components/Page";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { getState } from "@/lib/pipeline";
import { evidenceOf, type Bodies } from "@/lib/results";

type Params = Promise<{ id: string }>;

// 페르소나(목표 기반). 행동 변수 기반과 JTBD는 아직 만들지 않았다.
export default function Personas({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="페르소나" sub="인터뷰에서 목표가 서로 다른 사람들을 가상 인물로 정리했어요." />
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} />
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

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "persona_goal", "페르소나는");
  if (blocked) return blocked;
  const stored = state.results.persona_goal!;
  const { items } = stored.body as Bodies["persona_goal"];

  return (
    <>
      <div className="tabs">
        <button type="button" className="chip" aria-pressed="true">
          목표 기반 (Cooper)
        </button>
        <button type="button" className="chip" disabled title="행동 변수 기반은 준비 중이에요">
          행동 변수 기반
        </button>
        <button type="button" className="chip" disabled title="JTBD는 준비 중이에요">
          JTBD (잡 스토리)
        </button>
      </div>
      <span className="s13 muted">목표 기반: 사용자가 이루려는 목표를 중심으로 인물을 그려요. 실제 사람이 아니라 인터뷰를 바탕으로 만든 가상 인물이에요.</span>
      <ResultBar project={id} kind="persona_goal" body={stored.body} edited={stored.edited} {...state.status("persona_goal")}>
        <div className={`grid gap-6 ${items.length > 2 ? "min-[961px]:grid-cols-3" : "min-[961px]:grid-cols-2"}`}>
          {items.map((p, i) => {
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
        <Link href={`/projects/${id}/features`} className="link self-start">
          기능 도출로 가기 →
        </Link>
      </ResultBar>
    </>
  );
}
