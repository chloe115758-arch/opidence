import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { gate } from "@/components/Gate";
import { IdeaBoard, type IdeaColumn } from "@/components/Ideas";
import { InsightTabs, TabPanel } from "@/components/InsightTabs";
import { EmptyCard, PageHead } from "@/components/Page";
import { Pipeline } from "@/components/Pipeline";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { Banner } from "@/components/ui";
import { SIZE_NAME, isIdeation, sortedIdeas } from "@/lib/ideas";
import { getState } from "@/lib/pipeline";
import { rankInsights, type Bodies } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

// 아이디어·컨셉: 결과(컨셉 3개)를 먼저 보여 주고, 과정(해결할 질문과 아이디어)은 궁금할 때만 펼친다.
// 안쪽 흐름은 그대로다(테마 → 기회영역 → HMW → 아이디어 → 컨셉 3개. lib/ideas.ts). 화면에는 강의 용어를 쓰지 않는다: HMW는 "해결할 질문"이다.
// 주소는 예전 그대로 /features다. 결과는 project_results의 features 한 행에 담긴다.
export default function Features({ params, searchParams }: Props) {
  return (
    <>
      <PageHead title="아이디어·컨셉" sub="인터뷰에서 찾은 문제를 풀 컨셉 3개예요. 지금 바로 할 수 있는 것부터 나중에 할 것까지 크기가 달라요." />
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
    return <EmptyCard ill="group" title="예전 방식으로 만든 결과예요" desc="다시 정리하면 아이디어를 모아 컨셉 3개를 만들어요. MVP 추천 기능은 첫 번째 컨셉의 핵심 기능이 돼요." extra={<Pipeline project={id} steps={state.steps} changed={state.changed} center />} />;

  const tab = (await searchParams).tab === "ideas" ? "ideas" : "concepts"; // 예전 주소(?tab=hmw)는 컨셉으로 연다
  const base = `/projects/${id}/features`;
  const themes = rankInsights((state.results.insights?.body as Bodies["insights"] | undefined)?.items ?? [], state.utterances);
  const themeOf = (title: string) => themes.find((t) => t.item.title === title); // 테마 이름으로 찾는다. 인사이트를 다시 만들어 이름이 바뀌었으면 없다
  const bar = { project: id, kind: "features" as const, body, edited: stored.edited, hasPrevious: stored.hasPrevious, ...state.status("features") };
  const columns: IdeaColumn[] = body.areas.map((a, i) => ({ area: i, hmw: a.hmw, color: (i % 8) + 1, ideas: sortedIdeas(body, i).map(({ idea, index, star }) => ({ index, text: idea.text, mine: idea.mine, star })) }));

  return (
    <InsightTabs
      key={tab}
      initial={tab}
      first="concepts"
      base={base}
      label="아이디어·컨셉 보기"
      tabs={[
        ["concepts", "컨셉 3개"],
        ["ideas", `아이디어 전체 ${body.ideas.length}`],
      ]}
    >
      <TabPanel name="concepts">
        <ResultBar {...bar} only={["concepts"]} labels={{ concepts: "컨셉", name: "컨셉 이름", summary: "한 줄 설명" }} note="컨셉 이름, 한 줄 설명, 핵심 기능을 고칠 수 있어요.">
          {body.draft && (
            <Banner>
              <span className="row flex-wrap">
                <span className="grow s13">AI가 고른 아이디어로 만든 초안이에요. 마음에 드는 아이디어에 ★를 주면 그걸로 다시 만들 수 있어요.</span>
                <Link href={`${base}?tab=ideas`} className="btn sm">
                  아이디어 전체 보기
                </Link>
              </span>
            </Banner>
          )}
          <div className="grid items-start gap-6 min-[961px]:grid-cols-3">
            {body.concepts.map((c, i) => {
              const from = c.themes.map((title) => ({ title, t: themeOf(title) }));
              const people = new Set(from.flatMap((x) => x.t?.evidence.participants ?? []));
              // 바탕 아이디어를 해결할 질문별로 모은다
              const used = c.ideas.map((n) => body.ideas[n]).filter(Boolean);
              const questions = [...new Set(used.map((idea) => idea.area))].map((area) => ({ hmw: body.areas[area]?.hmw ?? "", ideas: used.filter((idea) => idea.area === area) }));
              return (
                <section key={i} className="card">
                  <div className="row flex-wrap">
                    <span className="rank" style={{ fontSize: 20 }} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="pill p-done">{SIZE_NAME[i]}</span>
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
                  <b className="s13 muted">
                    근거 · 테마 {from.length}개 · 참가자 {people.size}명
                  </b>
                  <div className="flow">
                    {from.length === 0 && <span className="small muted">연결된 테마가 없어요.</span>}
                    {from.map(({ title, t }) => (
                      <span key={title} className="chip" style={{ padding: "3px 10px", fontSize: 12 }}>
                        {title} {t ? `· ${t.evidence.participants.length}명` : ""}
                      </span>
                    ))}
                  </div>
                  <details className="group flex flex-col">
                    <summary className="link cursor-pointer list-none">
                      <span className="group-open:hidden">어떤 아이디어에서 나왔나 보기 ▾</span>
                      <span className="hidden group-open:inline">접기 ▴</span>
                    </summary>
                    <div className="mt-3 flex flex-col gap-3">
                      {questions.length === 0 && <span className="small muted">연결된 아이디어가 없어요.</span>}
                      {questions.map((q, k) => (
                        <div key={k} className="flex flex-col gap-1">
                          <span className="small muted">해결할 질문</span>
                          <b className="s13 break-words">{q.hmw}</b>
                          {q.ideas.map((idea, n) => (
                            <span key={n} className="s13 break-words">
                              •  {idea.text}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </details>
                </section>
              );
            })}
          </div>
          <span className="small muted">근거는 바탕이 된 테마와 그 테마를 말한 참가자 수예요. 컨셉은 AI가 만들었고 [수정]에서 고칠 수 있어요.</span>
        </ResultBar>
      </TabPanel>

      <TabPanel name="ideas">
        <ResultBar {...bar} only={["areas", "ideas"]} labels={{ ideas: "아이디어" }} note="해결할 질문과 아이디어의 글을 고칠 수 있어요. ★는 바뀌지 않아요.">
          {/* key: 아이디어를 더하면 보드를 새로 그린다 */}
          <IdeaBoard key={body.ideas.length} project={id} columns={columns} />
        </ResultBar>
      </TabPanel>
    </InsightTabs>
  );
}
