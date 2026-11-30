import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Board, type BoardColumn } from "@/components/Board";
import { ThemeMemo } from "@/components/Ideas";
import { CodeRename, InfoModal } from "@/components/Info";
import { InsightTabs, TabPanel } from "@/components/InsightTabs";
import { EvidenceLine, Quotes } from "@/components/Evidence";
import { EmptyCard, PageHead } from "@/components/Page";
import { Pipeline } from "@/components/Pipeline";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { TypePill } from "@/components/ThemeType";
import { Banner } from "@/components/ui";
import { isIdeation } from "@/lib/ideas";
import { getState } from "@/lib/pipeline";
import { VERDICT_LABEL, codebook, outsideHypotheses, rankInsights, verdictOf, type Bodies } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };
const PILL = { agree: "p-agree", disagree: "p-disagree", unknown: "p-wait" } as const;

// 인사이트: 가장 많이 나온 답변(참가자 수 순 Top 3) / 전체 묶음 / 코드북 / 가설별 판정 / 가설 밖의 발견.
// 묶기는 Thematic Analysis의 순서(코드 → 테마)를 따른다: 발언에 코드를 붙이고, 코드를 모아 테마를 만든다. 묶음 하나가 테마 하나다.
// 제목은 바로 그리고, 로그인 세션과 주소(?tab=)를 읽는 부분은 Suspense 안에서 읽는다.
export default function Insights({ params, searchParams }: Props) {
  return (
    <>
      <PageHead title="인사이트" sub="인터뷰에서 가장 많이 나온 이야기예요. 한 줄을 누르면 근거 인용이 펼쳐져요.">
        <Suspense fallback={null}>
          <HeadActions params={params} />
        </Suspense>
      </PageHead>
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeadActions({ params }: { params: Props["params"] }) {
  await connection();
  const { id } = await params;
  const { results } = await getState(id);
  if (!results.insights) return null;
  return (
    <Link href={`/projects/${id}/report`} className="btn">
      리포트에 담기
    </Link>
  );
}

// 펼치는 한 줄: 줄 전체가 단추다(키보드: Tab으로 닿고 Enter·Space로 펼친다).
function Fold({ open, summary, children }: { open?: boolean; summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group flex flex-col" open={open}>
      <summary className="row cursor-pointer list-none flex-wrap" style={{ justifyContent: "space-between" }}>
        {summary}
        <span className="link">
          <span className="group-open:hidden">인용 보기 ▾</span>
          <span className="hidden group-open:inline">접기 ▴</span>
        </span>
      </summary>
      <div className="mt-3.5 flex flex-col gap-3.5">{children}</div>
    </details>
  );
}

async function Body({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const base = `/projects/${id}`;
  const { transcripts, results, utterances, hypotheses, status, steps, changed } = await getState(id);

  if (transcripts.length === 0)
    return (
      <EmptyCard ill="group" title="아직 인사이트가 없어요" desc="인터뷰를 올리면 가장 많이 나온 이야기를 정리하고 근거 인용을 붙여요.">
        <Link href={`${base}/interviews`} className="btn">
          인터뷰 올리기
        </Link>
      </EmptyCard>
    );
  if (!results.insights)
    return <EmptyCard ill="group" title="아직 인사이트가 없어요" desc={`인터뷰 ${transcripts.length}건이 준비됐어요.`} extra={<Pipeline project={id} steps={steps} changed={changed} center />} />;

  const tab = ["all", "codes", "board", "hyp", "out"].includes((await searchParams).tab ?? "") ? (await searchParams).tab! : "top";
  const insights = results.insights.body as Bodies["insights"];
  const ranked = rankInsights(insights.items, utterances);
  const tabs = [
    ["top", "가장 많이 나온 답변"],
    ["all", `전체 묶음 ${insights.items.length}`],
    ["codes", "코드북"],
    ["board", "보드"],
    ["hyp", "가설별 판정"],
    ["out", "가설 밖의 발견"],
  ];
  const hypItems = (results.hypotheses?.body as Bodies["hypotheses"] | undefined)?.items;
  const bar = {
    project: id,
    kind: "insights" as const,
    body: insights,
    edited: results.insights.edited,
    hasPrevious: results.insights.hasPrevious,
    ...status("insights"),
    // 고치는 칸의 이름. 코드 이름·테마 이름·테마 정의만 고칠 수 있다(번호와 코드의 소속은 바뀌지 않는다).
    labels: { items: "테마", codes: "코드", title: "테마 이름", summary: "테마 정의", type: "테마 종류", name: "코드 이름" },
    note: "코드 이름, 테마 이름, 테마 정의, 테마 종류(불편·니즈·장점)를 고칠 수 있어요. 코드가 어느 테마에 속하는지와 근거 인용은 바뀌지 않아요.",
  };
  const codes = insights.codes; // 없으면 코드 단계가 생기기 전에 만든 결과다
  // 테마(순번)에 속한 코드를 칩으로 보여 준다
  const Chips = ({ theme }: { theme: number }) => {
    const mine = (codes ?? []).filter((c) => c.theme === theme);
    return mine.length === 0 ? null : (
      <div className="flow" aria-label="이 테마에 속한 코드">
        {mine.map((c, k) => (
          <span key={k} className="chip" style={{ padding: "3px 10px", fontSize: 12 }}>
            {c.name}
          </span>
        ))}
      </div>
    );
  };
  // 내 메모: 테마를 내가 어떻게 읽는지 적는 칸(선택). 아이디어·컨셉 결과의 그 테마 칸에 저장하고, 컨셉을 다시 만들 때 재료로 쓴다.
  // 그래서 아이디어·컨셉에 해결할 질문이 있는 테마(불편·니즈)에만 보인다. key: 저장한 뒤 다른 탭의 같은 메모도 새 값으로 맞춘다.
  const areas = isIdeation(results.features?.body) ? results.features.body.areas : [];
  const Memo = ({ title, where }: { title: string; where: string }) => {
    const index = areas.findIndex((a) => a.theme === title);
    return index < 0 ? null : <ThemeMemo key={areas[index].know} project={id} index={index} value={areas[index].know} where={where} />;
  };
  const reviewNote = codes && (
    <Banner info>
      <span className="s13">AI가 붙인 코드예요. 테마는 검토 후 확정해 주세요.</span>
    </Banner>
  );

  return (
    <>
      {/* 새 인터뷰가 있으면 알리기만 한다. 다시 정리는 눌러야 한다 */}
      {changed && (
        <section className="card">
          <Pipeline project={id} steps={steps} changed={changed} />
        </section>
      )}
      {/* 모든 탭을 한 번에 그려 보내고, 탭은 화면에서 바로 바뀐다(서버에 다시 묻지 않는다). key: 다른 곳에서 ?tab=으로 들어오면 그 탭으로 다시 맞춘다 */}
      <InsightTabs key={tab} initial={tab} base={`${base}/insights`} tabs={tabs}>

      <TabPanel name="top">
      {true && (
        <ResultBar {...bar} status={changed ? "fresh" : bar.status}>
          {reviewNote}
          {ranked.slice(0, 3).map(({ item, index, evidence }, i) => (
            <section key={i} className="card">
              <div className="row">
                <span className="rank" style={{ fontSize: 22 }} aria-hidden="true">
                  {i + 1}
                </span>
                <h2 className="grow m-0 font-bold" style={{ fontSize: 18, overflowWrap: "anywhere" }}>
                  {item.title}
                </h2>
                <TypePill type={item.type} />
              </div>
              {item.summary && <p className="m-0 break-words text-fg-2">{item.summary}</p>}
              <Chips theme={index} />
              <Memo title={item.title} where="top" />
              <Fold summary={<EvidenceLine evidence={evidence} />}>
                {evidence.checked.length === 0 ? <p className="m-0 text-fg-2">이 묶음에는 연결된 발언이 없어요.</p> : <Quotes project={id} evidence={evidence} max={5} />}
              </Fold>
            </section>
          ))}
          <span className="small muted">참가자 수가 많은 순서예요. 불편·니즈·장점은 AI가 붙인 종류이고 [수정]에서 바꿀 수 있어요. 인용은 원문 그대로예요.</span>
        </ResultBar>
      )}
      </TabPanel>

      <TabPanel name="all">
      {true && (
        <ResultBar {...bar} status={changed ? "fresh" : bar.status}>
          {reviewNote}
          <section className="card" style={{ gap: 0, padding: "8px 24px" }}>
            <div className="list">
              {ranked.map(({ item, index, evidence }, i) => (
                <div key={i} style={{ padding: "12px 0" }}>
                  <Fold
                    summary={
                      <>
                        <span className="rank" style={{ fontSize: 14 }} aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className="grow break-words">{item.title}</span>
                        <TypePill type={item.type} />
                        <span className="small muted">{evidence.verified.length > 0 ? `참가자 ${evidence.participants.length}명` : "근거 없음"}</span>
                      </>
                    }
                  >
                    {item.summary && <p className="m-0 break-words text-fg-2">{item.summary}</p>}
                    <Chips theme={index} />
                    <Memo title={item.title} where="all" />
                    <Quotes project={id} evidence={evidence} />
                  </Fold>
                </div>
              ))}
            </div>
          </section>
        </ResultBar>
      )}
      </TabPanel>

      <TabPanel name="board">
      {true &&
        (!codes ? (
          <EmptyCard
            ill="group"
            title="이 결과에는 코드가 없어 보드를 만들 수 없어요"
            desc="코드 단계가 생기기 전에 만든 결과예요. 다시 정리하면 코드마다 포스트잇 하나, 테마마다 열 하나로 볼 수 있어요."
            extra={<Pipeline project={id} steps={steps} changed={changed} center />}
          />
        ) : (
          (() => {
            // 열은 참가자 수가 많은 테마부터. 색은 테마의 원래 순번으로 정해 이름을 고쳐도 바뀌지 않는다(8개가 넘으면 다시 돈다).
            const book = codebook(insights, utterances);
            const note = (r: (typeof book)[number]) => ({ key: String(r.index), name: r.code.name, participants: r.evidence.participants.length, quotes: <Quotes project={id} evidence={r.evidence} /> });
            const columns: BoardColumn[] = ranked
              .map(({ item, index, evidence }) => ({ title: item.title, type: item.type, participants: evidence.participants.length, color: (index % 8) + 1, notes: book.filter((r) => r.code.theme === index).map(note) }))
              .filter((c) => c.notes.length > 0);
            const loose = book.filter((r) => !r.theme);
            if (loose.length > 0) columns.push({ title: "테마 없음", participants: new Set(loose.flatMap((r) => r.evidence.participants)).size, color: 0, notes: loose.map(note) });
            return (
              <>
                {reviewNote}
                <span className="s13 muted">테마마다 한 열, 코드마다 포스트잇 하나예요. 보기 전용이에요. 이름은 코드북과 전체 묶음에서 고칠 수 있어요.</span>
                <Board columns={columns} />
              </>
            );
          })()
        ))}
      </TabPanel>

      <TabPanel name="codes">
      {true &&
        (!codes ? (
          <EmptyCard
            ill="group"
            title="이 결과에는 코드가 없어요"
            desc="코드 단계가 생기기 전에 만든 결과예요. 다시 정리하면 발언마다 코드를 붙이고, 코드를 모아 테마를 만들어요."
            extra={<Pipeline project={id} steps={steps} changed={changed} center />}
          />
        ) : (
          <ResultBar {...bar} status={changed ? "fresh" : bar.status}>
            {reviewNote}
            <section className="card" style={{ gap: 0, padding: "8px 24px" }}>
              <div className="card-h" style={{ padding: "16px 0" }}>
                <h2>
                  코드 {codes.length}개
                  <InfoModal label="코드북 읽는 법 보기" title="코드북 읽는 법">
                    <p className="m-0">
                      <b>굵은 글씨</b>는 코드예요. 참가자의 발언에 AI가 붙인 짧은 이름표예요.
                    </p>
                    <p className="m-0">
                      <span className="pill p-done">칩</span>은 그 코드가 속한 테마예요. 비슷한 코드를 모아 테마 하나를 만들어요. 아직 테마에 묶이지 않은 코드는 “테마 없음”으로 보여요.
                    </p>
                    <p className="m-0">“참가자 n명”은 그 코드에 해당하는 말을 한 참가자 수예요. 코드 이름은 줄 끝의 [수정]으로 하나씩 고칠 수 있어요.</p>
                  </InfoModal>
                </h2>
                <span className="small muted">발언에 붙인 짧은 이름표예요. 말한 참가자가 많은 순서예요.</span>
              </div>
              <div className="list">
                {codebook(insights, utterances).map(({ code, index, theme, evidence }) => (
                  <div key={index} className="flex items-start gap-3" style={{ padding: "12px 0" }}>
                    <div className="min-w-0 flex-1">
                    <Fold
                      summary={
                        <>
                          <b className="break-words" style={{ flex: "1 1 200px", minWidth: 0 }}>
                            {code.name}
                          </b>
                          <span className={`pill ${theme ? "p-done" : "p-wait"}`} style={{ whiteSpace: "normal", maxWidth: "100%" }}>
                            {theme ?? "테마 없음"}
                          </span>
                          <span className="small muted flex-none">참가자 {evidence.participants.length}명</span>
                        </>
                      }
                    >
                      <Quotes project={id} evidence={evidence} />
                    </Fold>
                    </div>
                    <CodeRename project={id} index={index} name={code.name} />
                  </div>
                ))}
              </div>
            </section>
          </ResultBar>
        ))}
      </TabPanel>

      <TabPanel name="out">
      {true &&
        (!hypItems ? (
          <EmptyCard ill="group" title="가설 판정이 있어야 볼 수 있어요" desc="가설의 근거로 쓰이지 않은 이야기를 따로 모아 보여 주는 곳이에요. 가설이 없으면 모든 이야기가 전체 묶음에 있어요.">
            <Link href={`${base}/insights?tab=all`} className="btn sec">
              전체 묶음 보기
            </Link>
          </EmptyCard>
        ) : (
          (() => {
            // AI를 새로 부르지 않는다: 묶음의 근거가 어느 가설의 근거와도 겹치지 않는지만 본다(lib/results.ts).
            const out = outsideHypotheses(insights.items, hypItems, utterances);
            const Row = ({ r }: { r: (typeof out.many)[number] }) => (
              <div style={{ padding: "12px 0" }}>
                <Fold
                  summary={
                    <>
                      <span className="grow break-words">{r.item.title}</span>
                      <span className="small muted">참가자 {r.evidence.participants.length}명 ({r.evidence.participants.join(", ")})</span>
                    </>
                  }
                >
                  {r.item.summary && <p className="m-0 break-words text-fg-2">{r.item.summary}</p>}
                  <Quotes project={id} evidence={r.evidence} />
                </Fold>
              </div>
            );
            return (
              <>
                <section className="card">
                  <div className="card-h">
                    <h2>가설 밖의 발견 {out.many.length}개</h2>
                  </div>
                  {out.many.length === 0 ? (
                    <span className="s13 muted">가설과 상관없이 여러 명이 말한 이야기는 찾지 못했어요.</span>
                  ) : (
                    <div className="list">
                      {out.many.map((r) => (
                        <Row key={r.index} r={r} />
                      ))}
                    </div>
                  )}
                </section>
                {out.single.length > 0 && (
                  <section className="card">
                    <div className="card-h">
                      <h2>한 명만 말한 이야기 {out.single.length}개</h2>
                    </div>
                    <div className="list">
                      {out.single.map((r) => (
                        <Row key={r.index} r={r} />
                      ))}
                    </div>
                  </section>
                )}
                <span className="small muted">어느 가설의 근거로도 쓰이지 않은 발언으로만 된 묶음이에요. 제목과 요약은 전체 묶음에서 고칠 수 있어요.</span>
              </>
            );
          })()
        ))}
      </TabPanel>

      <TabPanel name="hyp">
      {true &&
        (hypotheses.length === 0 ? (
          <EmptyCard ill="logo" title="판정할 가설이 없어요" desc="가설은 인터뷰 전에 예상한 것이라 AI가 만들지 않아요. 홈에서 가설을 쓰면 가설마다 지지하는 말과 반대되는 말을 찾아 판정해 드려요.">
            <Link href={`${base}/edit`} className="btn sec">
              가설 쓰기
            </Link>
          </EmptyCard>
        ) : !results.hypotheses ? (
          <EmptyCard ill="logo" title="아직 가설을 판정하지 않았어요" desc={`가설 ${hypotheses.length}개가 준비됐어요.`} extra={<Pipeline project={id} steps={steps} changed={changed} center />} />
        ) : (
          <ResultBar project={id} kind="hypotheses" body={results.hypotheses.body} edited={results.hypotheses.edited} hasPrevious={results.hypotheses.hasPrevious} {...status("hypotheses")}>
            {(results.hypotheses.body as Bodies["hypotheses"]).items.map((item, i) => {
              const v = verdictOf(item, utterances);
              return (
                <section key={i} className="card">
                  <div className="row" style={{ alignItems: "flex-start" }}>
                    <span className={`pill ${PILL[v.verdict]}`}>{VERDICT_LABEL[v.verdict]}</span>
                    <b className="grow break-words">{item.text}</b>
                  </div>
                  <span className="s13 muted">
                    지지 근거 {v.support.verified.length}개 · 참가자 {v.support.participants.length}명 / 반대 근거 {v.counter.verified.length}개 · 참가자 {v.counter.participants.length}명
                    {v.byHand && " · 직접 고친 판정이에요"}
                  </span>
                  {item.summary && <p className="m-0 break-words">{item.summary}</p>}
                  {v.support.verified.length > 0 && (
                    <Fold summary={<b className="s13 muted">지지하는 말 {v.support.verified.length}개</b>}>
                      <Quotes project={id} evidence={v.support} />
                    </Fold>
                  )}
                  {/* 반대 근거는 항상 함께 보여 준다. 없으면 없다고 하지 않고 찾지 못했다고 한다(D-03) */}
                  {v.counter.verified.length > 0 ? (
                    <Fold summary={<b className="s13 muted">반대되는 말 {v.counter.verified.length}개</b>}>
                      <Quotes project={id} evidence={v.counter} />
                    </Fold>
                  ) : (
                    <Banner info>
                      <span className="s13">관련된 반대 의견을 확인하지 못했어요.</span>
                    </Banner>
                  )}
                  {v.mixed.verified.length > 0 && (
                    <Fold summary={<b className="s13 muted">섞인 말 {v.mixed.verified.length}개 (한 발언에 양쪽이 함께 있어요)</b>}>
                      <Quotes project={id} evidence={v.mixed} />
                    </Fold>
                  )}
                </section>
              );
            })}
            <span className="small muted">판정은 원문과 대조한 근거의 참가자 수로 정해요. 지지와 반대의 차이가 2명 이상일 때만 일치·불일치이고, 그 밖은 근거 부족이에요. 반박된 가설도 발견이에요.</span>
          </ResultBar>
        ))}
      </TabPanel>
      </InsightTabs>
    </>
  );
}
