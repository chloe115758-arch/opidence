import { ContentBadge, Typography } from "@montage-ui/core";
import type { ReactNode } from "react";
import { discoveryGroup, evidenceLevel } from "@/lib/cluster";
import { participantsOf } from "@/lib/evidence";
import type { StoredEvidence, StoredInsight } from "@/lib/store";
import { Quote } from "./Quote";

// 질문을 적고 분석했을 때의 결과(프롬프트 v2). 질문마다 "답과 근거 / 반대되는 말 / 양쪽이 섞인 말"을 보여 주고, 맨 아래에 "질문 밖의 발견"을 둔다.
// 근거 규칙은 묶음과 같다: 인용은 언제나 DB 원문이고, 없는 번호와 진행자 발언은 "근거 없음" 카드로 보인다.
// 판단은 코드가 한다: 인정된 지지 발언이 2개 이하이면 "근거가 약해요", 0개이면 AI가 쓴 요약을 접는다(lib/cluster.ts의 evidenceLevel).
export function QuestionResults({ insights }: { insights: StoredInsight[] }) {
  const answers = insights.filter((i) => i.kind === "answer");
  const discoveries = insights.filter((i) => i.kind === "discovery");
  return (
    <>
      {answers.map((a) => (
        <AnswerCard key={a.id} insight={a} />
      ))}
      <Discoveries items={discoveries} />
    </>
  );
}

const verifiedCount = (list: StoredEvidence[]) => list.filter((e) => e.status === "verified").length;
const keyOf = (e: StoredEvidence, i: number) => `${e.id}-${i}`;

// 한 칸의 제목(과 설명)과 내용
function Lane({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-fg">{title}</h3>
        {note && <p className="mt-1 text-sm text-fg-2">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const Notice = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl border border-dashed border-line-strong bg-fill px-4 py-3 text-sm text-fg-2">{children}</p>
);

// 대표 인용 1개를 먼저 보이고 나머지는 접는다(묶음 카드와 같은 방식). 인정된 근거가 있으면 그것이 대표다.
function QuoteFold({ evidence }: { evidence: StoredEvidence[] }) {
  const lead = evidence.find((e) => e.status === "verified") ?? evidence[0];
  if (!lead) return null;
  const rest = evidence.filter((e) => e !== lead);
  return (
    <div className="space-y-3">
      <Quote checked={lead} />
      {rest.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-accent hover:underline">
            <span className="group-open:hidden">원문 인용 {rest.length}개 더 보기</span>
            <span className="hidden group-open:inline">접기</span>
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {rest.map((e, i) => (
              <Quote key={keyOf(e, i)} checked={e} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function QuoteGrid({ evidence }: { evidence: StoredEvidence[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {evidence.map((e, i) => (
        <Quote key={keyOf(e, i)} checked={e} />
      ))}
    </div>
  );
}

function AnswerCard({ insight }: { insight: StoredInsight }) {
  const support = insight.evidence.filter((e) => e.stance === "support");
  const counter = insight.evidence.filter((e) => e.stance === "counter");
  const mixed = insight.evidence.filter((e) => e.stance === "mixed");
  const n = verifiedCount(support);
  const level = evidenceLevel(n);

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Typography as="h2" variant="headline1" weight="bold" sx={{ overflowWrap: "anywhere" }}>
          {insight.title}
        </Typography>
        {level === "ok" ? (
          <ContentBadge size="small" variant="solid" color="accent" accentColor="semantic.foreground.brand.primary">
            근거 {n}개
          </ContentBadge>
        ) : (
          // 약함·없음은 오류가 아니라 정상 상태다: 오류 색이 아니라 중립 색으로 둔다
          <ContentBadge size="small" variant="outlined" color="neutral">
            {level === "weak" ? `근거가 약해요 · ${n}개` : "근거 없음"}
          </ContentBadge>
        )}
      </div>

      <Lane title="답과 근거">
        {level === "none" ? (
          <>
            <Notice>원문에서 근거를 찾지 못했어요.</Notice>
            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-accent hover:underline">
                <span className="group-open:hidden">AI가 쓴 요약 보기 (근거 없음)</span>
                <span className="hidden group-open:inline">접기</span>
              </summary>
              <p className="mt-3 break-words text-fg-2">{insight.summary}</p>
              {support.length > 0 && (
                <div className="mt-3">
                  <QuoteGrid evidence={support} />
                </div>
              )}
            </details>
          </>
        ) : (
          <>
            <p className="break-words text-fg-2">{insight.summary}</p>
            {level === "weak" && <p className="text-sm text-fg-3">근거 발언이 {n}개예요. 원문을 직접 확인해 주세요.</p>}
            <QuoteFold evidence={support} />
          </>
        )}
      </Lane>

      <Lane title="반대되는 말">
        {verifiedCount(counter) === 0 && <Notice>반대되는 말을 찾지 못했어요. 없다는 뜻이 아니라 찾지 못했다는 뜻이에요.</Notice>}
        {counter.length > 0 && <QuoteGrid evidence={counter} />}
      </Lane>

      {mixed.length > 0 && (
        <Lane title="양쪽이 섞인 말" note="지지와 반대가 함께 들어 있어요.">
          <QuoteGrid evidence={mixed} />
        </Lane>
      )}
    </section>
  );
}

function DiscoveryCard({ insight }: { insight: StoredInsight }) {
  const labels = participantsOf(insight.evidence);
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Typography as="h3" variant="headline1" weight="bold" sx={{ overflowWrap: "anywhere" }}>
          {insight.title}
        </Typography>
        <ContentBadge size="small" variant="outlined" color="neutral">
          참가자 {labels.length}명 ({labels.join(", ")})
        </ContentBadge>
      </div>
      <p className="mt-2 break-words text-fg-2">{insight.summary}</p>
      <div className="mt-5">
        <QuoteFold evidence={insight.evidence} />
      </div>
    </section>
  );
}

// 질문 밖의 발견: 참가자 2명 이상이 말한 이야기를 먼저, 한 명만 말한 이야기는 접어서 보여 준다(소수 의견을 버리지 않는다).
// 인정된 근거가 없는 발견은 저장되지 않는다(lib/questionRows.ts).
function Discoveries({ items }: { items: StoredInsight[] }) {
  const group = (i: StoredInsight) => discoveryGroup(participantsOf(i.evidence).length);
  const many = items.filter((i) => group(i) === "many");
  const single = items.filter((i) => group(i) === "single");
  if (many.length === 0 && single.length === 0) return null;
  return (
    <section className="space-y-4">
      <div>
        <Typography as="h2" variant="headline1" weight="bold">
          질문 밖의 발견
        </Typography>
        <p className="mt-1 text-fg-2">
          {many.length > 0 ? "질문과 관계는 없지만 참가자 여러 명이 말한 이야기예요." : "질문과 관계는 없지만 참가자 여러 명이 말한 이야기는 찾지 못했어요."}
        </p>
      </div>
      {many.map((i) => (
        <DiscoveryCard key={i.id} insight={i} />
      ))}
      {single.length > 0 && (
        <details className="rounded-2xl border border-line bg-surface px-6 py-4">
          <summary className="cursor-pointer text-sm font-medium text-fg-2">한 명만 말한 이야기 {single.length}개 보기</summary>
          <div className="mt-4 space-y-4">
            {single.map((i) => (
              <DiscoveryCard key={i.id} insight={i} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
