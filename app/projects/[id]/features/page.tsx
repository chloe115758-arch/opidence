import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { gate } from "@/components/Gate";
import { IdeaBoard, KnowField, ScopePicker, type IdeaColumn } from "@/components/Ideas";
import { InsightTabs, TabPanel } from "@/components/InsightTabs";
import { EmptyCard, PageHead } from "@/components/Page";
import { Pipeline } from "@/components/Pipeline";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { TypePill } from "@/components/ThemeType";
import { Banner } from "@/components/ui";
import { SIZE_LABEL, TAG_LABEL, isIdeation, sortedIdeas } from "@/lib/ideas";
import { getState } from "@/lib/pipeline";
import { rankInsights, type Bodies } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

// 아이디어·컨셉: 테마 → 기회영역 → HMW → 아이디어 → 컨셉 3개. AI는 양을 맡고, 고르는 일(투표, 컨셉에 넣기)은 사람이 한다.
// 주소는 예전 그대로 /features다(기능 도출이 이 단계로 바뀌었다). 결과는 project_results의 features 한 행에 담긴다.
export default function Features({ params, searchParams }: Props) {
  return (
    <>
      <PageHead title="아이디어·컨셉" sub="테마에서 기회영역과 HMW를 만들고, 아이디어를 모아 크기가 다른 컨셉 3개로 정리해요." />
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Body({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "features", "아이디어와 컨셉은");
  if (blocked) return blocked;
  const stored = state.results.features!;
  const body = stored.body;
  // 아이디어·컨셉 단계가 생기기 전에 만든 결과(MVP만 있음)
  if (!isIdeation(body))
    return <EmptyCard ill="group" title="예전 방식으로 만든 결과예요" desc="다시 정리하면 기회영역과 HMW, 아이디어, 컨셉 3개를 만들어요. MVP 추천 기능은 첫 번째 컨셉의 핵심 기능이 돼요." extra={<Pipeline project={id} steps={state.steps} changed={state.changed} center />} />;

  const wanted = (await searchParams).tab ?? "";
  const tab = ["ideas", "concepts"].includes(wanted) ? wanted : "hmw";
  const base = `/projects/${id}/features`;
  const themes = rankInsights((state.results.insights?.body as Bodies["insights"] | undefined)?.items ?? [], state.utterances);
  const themeOf = (title: string) => themes.find((t) => t.item.title === title); // 테마 이름으로 찾는다. 인사이트를 다시 만들어 이름이 바뀌었으면 없다
  const bar = { project: id, kind: "features" as const, body, edited: stored.edited, hasPrevious: stored.hasPrevious, ...state.status("features") };
  const columns: IdeaColumn[] = body.areas.map((a, i) => ({ area: i, hmw: a.hmw, theme: a.theme, color: (i % 8) + 1, ideas: sortedIdeas(body.ideas, i).map(({ idea, index }) => ({ index, text: idea.text, tag: idea.tag, mine: idea.mine, votes: idea.votes, pick: idea.pick })) }));

  return (
    <InsightTabs
      key={tab}
      initial={tab}
      first="hmw"
      base={base}
      label="아이디어·컨셉 보기"
      tabs={[
        ["hmw", `기회영역·HMW ${body.areas.length}`],
        ["ideas", `아이디어 ${body.ideas.length}`],
        ["concepts", "컨셉 3개"],
      ]}
    >
      <TabPanel name="hmw">
        <ResultBar {...bar} only={["areas"]} labels={{ areas: "기회영역·HMW" }} note="기회영역과 HMW 문장을 고칠 수 있어요. 범위(넓음·알맞음·좁음)와 I know this는 카드에서 바로 고쳐요.">
          <span className="s13 muted">불편·니즈 테마마다 기회영역 한 줄과 “어떻게 하면 …할 수 있을까?” 질문 하나예요. I saw this는 인터뷰에서 본 것(테마), I know this는 내가 아는 것이에요.</span>
          {body.areas.map((a, i) => {
            const t = themeOf(a.theme);
            return (
              <section key={i} className="card">
                <div className="row flex-wrap">
                  <span className="small muted">I saw this</span>
                  <b className="grow break-words">{a.theme}</b>
                  <TypePill type={t?.item.type} />
                  <span className="small muted flex-none">{t ? `참가자 ${t.evidence.participants.length}명` : "지금 인사이트에 없는 테마"}</span>
                </div>
                <KnowField project={id} index={i} value={a.know} />
                <div>
                  <b className="s13 muted">기회영역</b>
                  <p className="m-0 break-words">{a.opportunity}</p>
                </div>
                <div>
                  <b className="s13 muted">HMW</b>
                  <p className="m-0 break-words" style={{ fontSize: 17, fontWeight: 500 }}>
                    {a.hmw}
                  </p>
                </div>
                <div className="row flex-wrap">
                  <span className="small muted">이 질문의 범위 (AI가 붙였고 바꿀 수 있어요)</span>
                  <ScopePicker project={id} index={i} value={a.scope} />
                </div>
              </section>
            );
          })}
        </ResultBar>
      </TabPanel>

      <TabPanel name="ideas">
        <ResultBar {...bar} only={["ideas"]} labels={{ ideas: "아이디어" }} note="아이디어의 글을 고칠 수 있어요. 도발 태그, 투표, 컨셉에 넣기는 바뀌지 않아요.">
          {/* key: 아이디어를 더하면 보드를 새로 그려 새 포스트잇의 투표 칸을 만든다 */}
          <IdeaBoard key={body.ideas.length} project={id} columns={columns} draft={body.draft} />
        </ResultBar>
      </TabPanel>

      <TabPanel name="concepts">
        <ResultBar {...bar} only={["concepts"]} labels={{ concepts: "컨셉", name: "컨셉 이름", summary: "한 줄 설명" }} note="컨셉 이름, 한 줄 설명, 핵심 기능을 고칠 수 있어요.">
          {body.draft && (
            <Banner>
              <span className="row flex-wrap">
                <span className="grow s13">AI가 고른 초안이에요. 투표 후 다시 만들어 주세요.</span>
                <Link href={`${base}?tab=ideas`} className="btn sm">
                  아이디어 투표하러 가기
                </Link>
              </span>
            </Banner>
          )}
          <div className="grid gap-6 min-[961px]:grid-cols-3">
            {body.concepts.map((c, i) => {
              const from = c.themes.map((title) => ({ title, t: themeOf(title) }));
              const people = new Set(from.flatMap((x) => x.t?.evidence.participants ?? []));
              return (
                <section key={i} className="card">
                  <div className="row flex-wrap">
                    <span className="rank" style={{ fontSize: 20 }} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="pill p-done">{SIZE_LABEL[i]}</span>
                    {i === 0 && <span className="pill p-ok">MVP 추천</span>}
                  </div>
                  <h2 className="m-0 break-words font-bold" style={{ fontSize: 18 }}>
                    {c.name}
                  </h2>
                  <p className="m-0 break-words text-fg-2">{c.summary}</p>
                  <b className="s13 muted">핵심 기능</b>
                  <div className="flex flex-col gap-2">
                    {c.features.map((f, k) => (
                      <span key={k} className="break-words">
                        •  {f}
                      </span>
                    ))}
                  </div>
                  <b className="s13 muted">바탕이 된 테마 · 참가자 {people.size}명</b>
                  <div className="flow">
                    {from.length === 0 && <span className="small muted">표시된 테마가 없어요.</span>}
                    {from.map(({ title, t }) => (
                      <span key={title} className="chip" style={{ padding: "3px 10px", fontSize: 12 }}>
                        {title} {t ? `· ${t.evidence.participants.length}명` : ""}
                      </span>
                    ))}
                  </div>
                  <details className="group flex flex-col">
                    <summary className="row cursor-pointer list-none flex-wrap">
                      <b className="s13 muted">바탕이 된 아이디어 {c.ideas.length}개</b>
                      <span className="link">
                        <span className="group-open:hidden">보기 ▾</span>
                        <span className="hidden group-open:inline">접기 ▴</span>
                      </span>
                    </summary>
                    <div className="mt-2 flex flex-col gap-1">
                      {c.ideas.map((n) => body.ideas[n]).filter(Boolean).map((idea, k) => (
                        <span key={k} className="s13 break-words">
                          •  {idea.text} <span className="muted">· {TAG_LABEL[idea.tag]}</span>
                        </span>
                      ))}
                    </div>
                  </details>
                </section>
              );
            })}
          </div>
          <span className="small muted">컨셉의 근거는 바탕이 된 테마를 말한 참가자 수예요. 요약과 제안은 AI가 도출하고 작성자가 검토해요.</span>
        </ResultBar>
      </TabPanel>
    </InsightTabs>
  );
}
