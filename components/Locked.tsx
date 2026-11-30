import { connection } from "next/server";
import { Suspense } from "react";
import { getInsights, getTranscripts } from "@/lib/data";
import { LockedCard, PageHead } from "./Page";

// 잠금 화면: 제목은 바로 그리고, 인터뷰·인사이트가 있는지 읽는 카드만 Suspense 안에 둔다.
export function Locked({ title, topic }: { title: string; topic: string }) {
  return (
    <>
      <PageHead title={title} />
      <Suspense fallback={<section className="card empty" role="status" aria-busy="true" style={{ minHeight: 320 }}><span className="sr-only">불러오는 중…</span></section>}>
        <State title={title} topic={topic} />
      </Suspense>
    </>
  );
}

async function State({ title, topic }: { title: string; topic: string }) {
  await connection();
  const [transcripts, insights] = await Promise.all([getTranscripts(), getInsights()]);
  return <LockedCard title={title} topic={topic} interviews={transcripts.length} insights={insights.length} />;
}
