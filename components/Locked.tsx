import { connection } from "next/server";
import { Suspense } from "react";
import { getResults, getTranscripts } from "@/lib/data";
import { LockedCard, PageHead } from "./Page";

type Params = Promise<{ id: string }>;

// 잠금 화면: 제목은 바로 그리고, 이 프로젝트에 인터뷰·인사이트가 있는지 읽는 카드만 Suspense 안에 둔다.
export function Locked({ title, topic, params }: { title: string; topic: string; params: Params }) {
  return (
    <>
      <PageHead title={title} />
      <Suspense fallback={<section className="card empty" role="status" aria-busy="true" style={{ minHeight: 320 }}><span className="sr-only">불러오는 중…</span></section>}>
        <State title={title} topic={topic} params={params} />
      </Suspense>
    </>
  );
}

async function State({ title, topic, params }: { title: string; topic: string; params: Params }) {
  await connection();
  const { id } = await params;
  const [transcripts, results] = await Promise.all([getTranscripts(id), getResults(id)]);
  return <LockedCard base={`/projects/${id}`} title={title} topic={topic} interviews={transcripts.length} insights={results.insights ? 1 : 0} />;
}
