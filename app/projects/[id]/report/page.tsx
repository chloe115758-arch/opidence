import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Report } from "@/components/Report";
import { getInsights, getLastAnalysisAt, getTranscripts } from "@/lib/data";

// 리포트: 인사이트가 있으면 Markdown 리포트, 없으면 빈 상태. 섹션 고르기는 9단계에서 만든다.
type Params = Promise<{ id: string }>;

export default function ReportPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PageHead title="리포트" />}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const [transcripts, insights, analyzedAt] = await Promise.all([getTranscripts(id), getInsights(id), getLastAnalysisAt(id)]);
  if (insights.length > 0)
    return <Report insights={insights.map(({ title, summary, evidence }) => ({ title, summary, evidence }))} transcriptCount={transcripts.length} analyzedAt={analyzedAt} />;
  return (
    <>
      <PageHead title="리포트" />
      <EmptyCard ill="logo" title="아직 내보낼 내용이 없어요" desc="인터뷰를 올리고 인사이트를 만들면 리포트를 만들 수 있어요.">
        <Link className="btn" href={`/projects/${id}/${transcripts.length > 0 ? "insights" : "interviews"}`}>
          {transcripts.length > 0 ? "인사이트로 가기" : "인터뷰 올리기"}
        </Link>
      </EmptyCard>
    </>
  );
}
