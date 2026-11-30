import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Analyze } from "@/components/Analyze";
import { EmptyCard, PageHead } from "@/components/Page";
import { Quote } from "@/components/Quote";
import { InsightListSkeleton } from "@/components/Skeletons";
import { getInsights, getRemainingAnalyses, getTranscripts } from "@/lib/data";
import { participantsOf } from "@/lib/evidence";

// 인사이트: 주제별 묶음과 근거 인용(프로토타입의 인사이트 화면 모양).
// 제목과 설명은 바로 그리고, 로그인 세션을 읽는 부분(머리줄 버튼, 묶음 목록)은 각각 Suspense 안에서 읽는다.
type Params = Promise<{ id: string }>;

export default function Insights({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="인사이트" sub="인터뷰에서 나온 이야기를 주제별로 묶었어요. 한 줄을 누르면 근거 인용이 펼쳐져요.">
        <Suspense fallback={null}>
          <HeadActions params={params} />
        </Suspense>
      </PageHead>
      <Suspense fallback={<InsightListSkeleton />}>
        <InsightList params={params} />
      </Suspense>
    </>
  );
}

// 인사이트가 있을 때만 머리줄에 [다시 분석하기] [리포트에 담기]를 둔다. 없으면 빈 상태 카드 안에 [분석하기]가 있다.
async function HeadActions({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const [insights, remaining] = await Promise.all([getInsights(id), getRemainingAnalyses()]);
  if (insights.length === 0) return null;
  return (
    <>
      <Analyze project={id} remaining={remaining} hasInsights />
      <Link href={`/projects/${id}/report`} className="btn self-start">
        리포트에 담기
      </Link>
    </>
  );
}

async function InsightList({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const [transcripts, insights, remaining] = await Promise.all([getTranscripts(id), getInsights(id), getRemainingAnalyses()]);

  if (transcripts.length === 0)
    return (
      <EmptyCard ill="group" title="아직 인사이트가 없어요" desc="인터뷰를 올리면 비슷한 발언을 주제별로 묶고 근거 인용을 붙여요.">
        <Link href={`/projects/${id}/interviews`} className="btn">
          인터뷰 올리기
        </Link>
      </EmptyCard>
    );
  if (insights.length === 0)
    return (
      <EmptyCard
        ill="group"
        title="아직 인사이트가 없어요"
        desc={`인터뷰 ${transcripts.length}건이 준비됐어요. 분석하면 비슷한 발언을 주제별로 묶고 근거 인용을 붙여요. 묶을 만한 주제가 없으면 분석해도 비어 있을 수 있어요.`}
        extra={<Analyze project={id} remaining={remaining} hasInsights={false} />}
      />
    );

  return (
    <>
      {/* Top 3, 가설별 판정, 가설 밖의 발견은 5단계에서 만든다. 그때까지 칩만 보이고 누를 수 없다 */}
      <div className="tabs">
        <button type="button" className="chip" disabled title="Top 3는 준비 중이에요">
          Top 3
        </button>
        <button type="button" className="chip" aria-pressed="true">
          전체 묶음 {insights.length}
        </button>
        <button type="button" className="chip" disabled title="가설별 판정은 준비 중이에요">
          가설별 판정
        </button>
        <button type="button" className="chip" disabled title="가설 밖의 발견은 준비 중이에요">
          가설 밖의 발견
        </button>
      </div>

      {insights.map((insight, i) => {
        const verified = insight.evidence.filter((e) => e.status === "verified").length;
        const who = participantsOf(insight.evidence);
        return (
          <section key={insight.id} className="card">
            <div className="row">
              <span className="rank" style={{ fontSize: 22 }} aria-hidden="true">
                {i + 1}
              </span>
              <h2 className="grow m-0 font-bold" style={{ fontSize: 18, overflowWrap: "anywhere" }}>
                {insight.title}
              </h2>
            </div>
            {insight.summary && <p className="m-0 break-words text-fg-2">{insight.summary}</p>}
            {/* 줄 전체가 펼치는 단추다(키보드: Tab으로 닿고 Enter·Space로 펼친다). 첫 묶음은 펼쳐 둔다 */}
            <details className="group flex flex-col" open={i === 0}>
              <summary className="row cursor-pointer list-none flex-wrap" style={{ justifyContent: "space-between" }}>
                {verified > 0 ? (
                  <span className="s13 muted">
                    참가자 {who.length}명 ({who.join(", ")}) · 근거 {verified}개
                  </span>
                ) : (
                  <span className="pill p-wait">근거 없음</span>
                )}
                <span className="link">
                  <span className="group-open:hidden">인용 보기 ▾</span>
                  <span className="hidden group-open:inline">접기 ▴</span>
                </span>
              </summary>
              <div className="mt-3.5 flex flex-col gap-3.5">
                {insight.evidence.length === 0 ? (
                  <p className="m-0 text-fg-2">이 묶음에는 연결된 발언이 없어요.</p>
                ) : (
                  insight.evidence.map((e) => <Quote key={e.id} project={id} checked={e} />)
                )}
              </div>
            </details>
          </section>
        );
      })}
      <span className="small muted">인용은 원문 그대로예요. 묶음 제목과 요약은 AI가 만들었어요.</span>
    </>
  );
}
