import { connection } from "next/server";
import { Suspense } from "react";
import { EvidenceLine, Quotes } from "@/components/Evidence";
import { AddFeature, MoveButtons } from "@/components/FeatureTools";
import { gate } from "@/components/Gate";
import { PageHead } from "@/components/Page";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { getState } from "@/lib/pipeline";
import { evidenceOf, type Bodies } from "@/lib/results";

type Params = Promise<{ id: string }>;

// 기능 도출: MVP 추천 기능 3개(↑ ↓로 순서 바꾸기) + 하면 좋은 기능(직접 추가). 끌어서 순서 바꾸기는 만들지 않았다.
export default function Features({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="기능 도출" sub="인사이트에서 먼저 만들 기능을 골랐어요. 순서를 바꾸거나 직접 고칠 수 있어요." />
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} />
      </Suspense>
    </>
  );
}

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "features", "MVP 기능은");
  if (blocked) return blocked;
  const stored = state.results.features!;
  const { mvp, nice } = stored.body as Bodies["features"];

  return (
    <ResultBar project={id} kind="features" body={stored.body} edited={stored.edited} hasPrevious={stored.hasPrevious} title="MVP 추천 기능" {...state.status("features")}>
      <div className="flex flex-col gap-3">
        {mvp.map((f, i) => {
          const evidence = evidenceOf(f.ids, state.utterances);
          return (
            <section key={i} className="card mvp">
              <span className="rank" style={{ fontSize: 20 }} aria-hidden="true">
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <b className="break-words" style={{ fontSize: 17 }}>
                  {f.title}
                </b>
                <span className="muted break-words">{f.reason}</span>
                <details className="group flex flex-col">
                  <summary className="row cursor-pointer list-none flex-wrap">
                    <EvidenceLine evidence={evidence} />
                    <span className="link">
                      <span className="group-open:hidden">인용 보기 ▾</span>
                      <span className="hidden group-open:inline">접기 ▴</span>
                    </span>
                  </summary>
                  <div className="mt-3 flex flex-col gap-3">
                    <Quotes project={id} evidence={evidence} max={5} />
                  </div>
                </details>
              </div>
              <MoveButtons project={id} index={i} count={mvp.length} />
            </section>
          );
        })}
      </div>
      <h2 className="m-0" style={{ fontSize: 16, fontWeight: 600 }}>
        하면 좋은 기능
      </h2>
      <section className="card">
        {nice.length === 0 && <span className="s13 muted">하면 좋은 기능은 없어요.</span>}
        {nice.map((f, i) => {
          const evidence = evidenceOf(f.ids, state.utterances);
          const n = evidence.participants.length;
          return (
            <div key={i} className="row flex-wrap" style={{ alignItems: "flex-start" }}>
              <span className="grow min-w-0 break-words">
                •  <b>{f.title}</b> <span className="muted">{f.reason}</span>
              </span>
              <span className="small muted flex-none">{f.ids.length === 0 ? "직접 추가" : n === 0 ? "근거 없음" : n === 1 ? "참가자 1명 · 근거가 약해요" : `참가자 ${n}명`}</span>
            </div>
          );
        })}
        <AddFeature project={id} />
      </section>
    </ResultBar>
  );
}
