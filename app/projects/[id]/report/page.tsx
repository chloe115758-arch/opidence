import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Report } from "@/components/Report";
import { getState } from "@/lib/pipeline";
import { rankInsights, type Bodies } from "@/lib/results";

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
  const { transcripts, results, utterances } = await getState(id);
  // 묶음은 참가자 수 순으로, 근거는 원문과 대조한 결과로 넘긴다
  const insights = rankInsights((results.insights?.body as Bodies["insights"] | undefined)?.items ?? [], utterances).map(({ item, evidence }) => ({ title: item.title, summary: item.summary, evidence: evidence.checked }));
  const analyzedAt = results.insights?.updatedAt ?? null;
  if (insights.length > 0)
    return <Report insights={insights} transcriptCount={transcripts.length} analyzedAt={analyzedAt} />;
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
