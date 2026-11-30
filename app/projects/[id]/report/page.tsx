import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Report } from "@/components/Report";
import { getState } from "@/lib/pipeline";
import { SIZE_LABEL, isIdeation } from "@/lib/ideas";
import type { ReportExtra } from "@/lib/report";
import { VERDICT_LABEL, evidenceOf, rankInsights, verdictOf, type Bodies } from "@/lib/results";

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
  const { info, transcripts, results, utterances } = await getState(id);
  // 묶음은 참가자 수 순으로, 근거는 원문과 대조한 결과로 넘긴다
  const ranked = rankInsights((results.insights?.body as Bodies["insights"] | undefined)?.items ?? [], utterances);
  const insights = ranked.map(({ item, evidence }) => ({ title: item.title, summary: item.summary, evidence: evidence.checked }));
  const analyzedAt = results.insights?.updatedAt ?? null;
  if (insights.length > 0)
    {
    // 있는 결과를 모두 담는다. 글은 사람이 고친 내용 그대로, 인용과 참가자 수는 원문과 대조한 것만.
    const hyp = results.hypotheses?.body as Bodies["hypotheses"] | undefined;
    const personas = results.persona_goal?.body as Bodies["persona_goal"] | undefined;
    const features = results.features?.body as Bodies["features"] | undefined;
    const conclusion = results.conclusion?.body as Bodies["conclusion"] | undefined;
    const count = (list: string[]) => evidenceOf(list, utterances).participants.length;
    const extra: ReportExtra = {
      purpose: info?.purpose,
      conclusion,
      hypotheses: hyp?.items.map((h) => {
        const v = verdictOf(h, utterances);
        return { text: h.text, verdict: VERDICT_LABEL[v.verdict], summary: h.summary, support: v.support.participants.length, counter: v.counter.participants.length };
      }),
      personas: personas?.items.map((p) => ({ ...p, quote: evidenceOf(p.ids, utterances).verified[0] })),
      // 컨셉의 근거는 바탕이 된 테마를 말한 참가자 수다(테마 이름으로 지금 인사이트에서 찾는다)
      concepts: isIdeation(features)
        ? features.concepts.map((c, i) => ({
            size: SIZE_LABEL[i] ?? "",
            name: c.name,
            summary: c.summary,
            features: c.features,
            participants: new Set(c.themes.flatMap((title) => ranked.find((r) => r.item.title === title)?.evidence.participants ?? [])).size,
          }))
        : undefined,
      mvp: features?.mvp.map((f) => ({ title: f.title, reason: f.reason, participants: count(f.ids) })),
      nice: features?.nice.map((f) => ({ title: f.title, reason: f.reason, participants: count(f.ids) })),
    };
    return <Report insights={insights} transcriptCount={transcripts.length} analyzedAt={analyzedAt} extra={extra} />;
  }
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
