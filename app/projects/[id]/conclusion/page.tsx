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

// 결론: 문제 정의, 핵심 인사이트, 제안, 한계.
export default function Conclusion({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="결론" sub="리서치 전체를 한 장으로 정리했어요.">
        <Suspense fallback={null}>
          <ToReport params={params} />
        </Suspense>
      </PageHead>
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} />
      </Suspense>
    </>
  );
}

async function ToReport({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  return (await getState(id)).results.conclusion ? (
    <Link href={`/projects/${id}/report`} className="btn">
      리포트 내보내기
    </Link>
  ) : null;
}

const Bullets = ({ title, items }: { title: string; items: string[] }) => (
  <section className="card">
    <div className="card-h">
      <h2>{title}</h2>
    </div>
    <div className="flex flex-col gap-2">
      {items.length === 0 && <span className="s13 muted">없어요.</span>}
      {items.map((s, i) => (
        <span key={i} className="break-words">
          •  {s}
        </span>
      ))}
    </div>
  </section>
);

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "conclusion", "결론은");
  if (blocked) return blocked;
  const stored = state.results.conclusion!;
  const c = stored.body as Bodies["conclusion"];
  const evidence = evidenceOf(c.ids, state.utterances);

  return (
    <ResultBar project={id} kind="conclusion" body={stored.body} edited={stored.edited} hasPrevious={stored.hasPrevious} {...state.status("conclusion")}>
      <section className="card">
        <div className="card-h">
          <h2>문제 정의</h2>
        </div>
        <p className="m-0 break-words" style={{ fontSize: 17, fontWeight: 500 }}>
          {c.problem}
        </p>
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
      </section>
      <Bullets title="핵심 인사이트" items={c.insights} />
      {/* 장점 테마에서 온 한 줄. 문제 정의와 제안은 불편·니즈를 주재료로 쓴다 */}
      {c.strength && (
        <section className="card">
          <div className="card-h">
            <h2>
              지켜야 할 강점 <span className="pill p-ok">장점</span>
            </h2>
          </div>
          <p className="m-0 break-words">{c.strength}</p>
        </section>
      )}
      <div className="grid gap-6 min-[961px]:grid-cols-2">
        <Bullets title="제안" items={c.proposals} />
        <Bullets title="한계" items={c.limits} />
      </div>
      <span className="small muted">요약과 제안은 AI가 도출하고 작성자가 검토했어요. 인용은 원문 그대로예요.</span>
    </ResultBar>
  );
}
