import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Pipeline } from "@/components/Pipeline";
import { Bone } from "@/components/Skeletons";
import { TypePill } from "@/components/ThemeType";
import { isIdeation, mvpOf } from "@/lib/ideas";
import { getState } from "@/lib/pipeline";
import { VERDICT_LABEL, rankInsights, verdictOf, type Bodies, type Kind } from "@/lib/results";

type Params = Promise<{ id: string }>;
const PILL = { agree: "p-agree", disagree: "p-disagree", unknown: "p-wait" } as const;
// 한국 시간으로 "11월 26일". 한국은 서머타임이 없어 +9시간 고정.
const day = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};

// 프로젝트 홈(대시보드). design-handoff.md의 "Figma에서 직접 고친 것" 순서:
// 머리줄(제목, 목적, 리포트 내보내기) → 진행 현황 → 가설 판정 | 가장 많이 나온 답변 → 결론 | 페르소나 | MVP 추천 기능.
// 제목이 프로젝트 이름이라 화면 전체가 로그인 세션을 읽은 뒤에 그려진다.
export default function Home({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div className="head" role="status" aria-busy="true">
          <div>
            <h1>
              <Bone>프로젝트 이름</Bone>
            </h1>
            <p>
              <Bone>리서치 목적이 들어갈 자리예요</Bone>
            </p>
          </div>
        </div>
      }
    >
      <Body params={params} />
    </Suspense>
  );
}

// 미리보기 카드: 제목 + [열기] + 내용. 아직 없으면 안내 한 줄.
function Preview({ title, href, empty, open = "열기", children }: { title: string; href: string; empty: string; open?: string; children?: ReactNode }) {
  return (
    <section className="card">
      <div className="card-h">
        <h2>{title}</h2>
        <Link href={href} className="link">
          {open}
        </Link>
      </div>
      {children ?? <span className="s13 muted">{empty}</span>}
    </section>
  );
}

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const { info: project, transcripts, results, utterances, status, steps, changed } = await getState(id);
  if (!project) notFound();
  const base = `/projects/${id}`;
  const filled = project.purpose || project.hypotheses.length > 0;
  const head = (
    <PageHead title={project.name} sub={project.purpose ? `리서치 목적 · ${project.purpose}` : "리서치 목적과 가설은 나중에 정해도 돼요."}>
      <Link href={`${base}/edit`} className="btn sec">
        목적·가설 {filled ? "고치기" : "쓰기"}
      </Link>
      {results.insights && (
        <Link href={`${base}/report`} className="btn sec">
          리포트 내보내기
        </Link>
      )}
    </PageHead>
  );

  // 인터뷰가 아직 없으면 빈 상태: 가설 카드와 첫 인터뷰 올리기
  if (transcripts.length === 0)
    return (
      <>
        {head}
        {project.hypotheses.length > 0 && (
          <section className="card">
            <div className="card-h">
              <h2>가설</h2>
            </div>
            <ol className="list m-0 list-none p-0">
              {project.hypotheses.map((h, i) => (
                <li key={i} className="row" style={{ padding: "10px 0" }}>
                  <span className="rank" style={{ fontSize: 14 }} aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="grow break-words" style={{ fontWeight: 500 }}>
                    {h}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <EmptyCard ill="logo" title="첫 인터뷰를 올려 시작해 보세요" desc="인터뷰 전사본만 올리면 돼요. 가장 많이 나온 답변, 가설 판정, 페르소나, MVP 추천 기능, 결론까지 AI가 차례로 만들고, 결과는 직접 고칠 수 있어요.">
          <Link className="btn" href={`${base}/interviews`}>
            인터뷰 올리기
          </Link>
        </EmptyCard>
      </>
    );

  // 진행 현황 5칸. 완료(최신), 다시 만들기 필요(낡음), 대기(아직 없음).
  const insights = results.insights?.body as Bodies["insights"] | undefined;
  const hyp = results.hypotheses?.body as Bodies["hypotheses"] | undefined;
  const personas = results.persona_goal?.body as Bodies["persona_goal"] | undefined;
  const features = results.features?.body as Bodies["features"] | undefined;
  const conclusion = results.conclusion?.body as Bodies["conclusion"] | undefined;
  const cell = (kind: Kind, note: string) => {
    const st = status(kind).status;
    return st === "missing" ? { pill: "p-wait", text: "대기", note: "—", redo: false } : st === "stale" ? { pill: "p-redo", text: "다시 만들기 필요", note: "", redo: true } : { pill: "p-done", text: "완료", note, redo: false };
  };
  const progress = [
    { label: "인터뷰", href: `${base}/interviews`, pill: "p-done", text: "완료", note: `${transcripts.length}건`, redo: false },
    { label: "인사이트", href: `${base}/insights`, ...cell("insights", results.insights ? day(results.insights.updatedAt) : "") },
    { label: "페르소나", href: `${base}/personas`, ...cell("persona_goal", personas ? `${personas.items.length}명` : "") },
    { label: "아이디어·컨셉", href: `${base}/features`, ...cell("features", isIdeation(features) ? `아이디어 ${features.ideas.length}개` : features ? `MVP ${features.mvp.length}개` : "") },
    { label: "결론", href: `${base}/conclusion`, ...cell("conclusion", results.conclusion ? day(results.conclusion.updatedAt) : "") },
  ];
  const redo = progress.some((p) => p.redo) || (!!results.hypotheses && status("hypotheses").status === "stale");
  const hypReason = results.hypotheses && status("hypotheses").reason === "hypotheses";
  const top = rankInsights(insights?.items ?? [], utterances).slice(0, 3);

  return (
    <>
      {head}

      <section className="card">
        <div className="card-h">
          <h2>진행 현황</h2>
          {redo && (
            <span className="s13" style={{ color: "var(--warn)", fontWeight: 600 }}>
              {changed === "added" ? "새 인터뷰가 있어 다시 만들 단계가 있어요" : changed ? "인터뷰가 바뀌어 다시 만들 단계가 있어요" : hypReason ? "가설이 바뀌어 다시 만들 단계가 있어요" : "다시 만들 단계가 있어요"}
            </span>
          )}
        </div>
        <div className="steps">
          {progress.map((p, i) => (
            <Link key={p.label} href={p.href} className={`step ${p.redo ? "redo" : ""}`}>
              <span className="t">
                <small>{i + 1}</small>
                {p.label}
              </span>
              <span className="row flex-wrap" style={{ gap: 6 }}>
                <span className={`pill ${p.pill}`}>{p.text}</span>
                <span className="small muted">{p.note}</span>
              </span>
            </Link>
          ))}
        </div>
        <Pipeline project={id} steps={steps} changed={changed} />
      </section>

      <div className="grid gap-6 min-[961px]:grid-cols-[7fr_5fr]">
        <section className="card">
          <div className="card-h">
            <h2>가설 판정</h2>
            <Link href={`${base}/insights?tab=hyp`} className="link">
              인사이트에서 보기
            </Link>
          </div>
          {project.hypotheses.length === 0 ? (
            <span className="s13 muted">가설이 없어요. 가설을 쓰면 가설마다 지지하는 말과 반대되는 말을 찾아 판정해 드려요.</span>
          ) : !hyp ? (
            <span className="s13 muted">가설 {project.hypotheses.length}개를 아직 판정하지 않았어요.</span>
          ) : (
            <>
              <div className="list">
                {hyp.items.map((item, i) => {
                  const v = verdictOf(item, utterances);
                  const side = v.verdict === "disagree" ? v.counter : v.support;
                  return (
                    <div key={i} className="hy">
                      <div className="row" style={{ alignItems: "flex-start" }}>
                        <span className={`pill ${PILL[v.verdict]}`}>{VERDICT_LABEL[v.verdict]}</span>
                        <span className="grow break-words" style={{ fontWeight: 500 }}>
                          {item.text}
                        </span>
                      </div>
                      <span className="small muted">
                        {v.verdict === "disagree" ? "반대" : "지지"} 근거 {side.verified.length}개 · 참가자 {side.participants.length}명
                      </span>
                    </div>
                  );
                })}
              </div>
              <span className="small muted">반박된 가설도 발견이에요. 판정마다 지지와 반대 근거를 함께 확인해 주세요.</span>
            </>
          )}
        </section>

        <section className="card">
          <div className="card-h">
            <h2>가장 많이 나온 답변</h2>
            <Link href={`${base}/insights`} className="link">
              전체 보기
            </Link>
          </div>
          {top.length === 0 ? (
            <span className="s13 muted">아직 정리하지 않았어요. [정리 시작]을 누르면 채워져요.</span>
          ) : (
            <div className="list">
              {top.map(({ item, evidence }, i) => (
                <Link key={i} href={`${base}/insights`} className="lrow" style={{ padding: "10px 0", color: "inherit" }}>
                  <span className="rank" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="grow break-words" style={{ fontWeight: 500, flex: 1, minWidth: 0 }}>
                    {item.title}
                  </span>
                  <TypePill type={item.type} />
                  <span className="small muted flex-none">참가자 {evidence.participants.length}명</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-6 min-[961px]:grid-cols-3">
        <Preview title="결론" href={`${base}/conclusion`} empty="아직 없어요.">
          {conclusion && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{conclusion.problem}</p>}
        </Preview>
        <Preview title="페르소나" href={`${base}/personas`} empty="아직 없어요.">
          {personas &&
            personas.items.map((p, i) => (
              <div key={i} className="min-w-0">
                <b className="break-words">{p.name}</b>
                <div className="s13 muted break-words">{p.summary}</div>
              </div>
            ))}
        </Preview>
        {/* MVP 추천 기능 = 첫 번째 컨셉(현재 + 필수)의 핵심 기능 */}
        <Preview title="MVP 추천 기능" href={`${base}/features?tab=concepts`} open="컨셉 3개 보기" empty="아직 없어요.">
          {features && isIdeation(features) && features.concepts[0] && <span className="s13 muted break-words">컨셉 ① {features.concepts[0].name}</span>}
          {/* 컨셉을 사람이 고쳤을 수 있으므로 저장된 mvp가 아니라 지금의 컨셉 ①에서 꺼낸다 */}
          {features &&
            (isIdeation(features) ? mvpOf(features.concepts) : features.mvp).map((f, i) => (
              <div key={i} className="row">
                <span className="rank" style={{ fontSize: 14 }} aria-hidden="true">
                  {i + 1}
                </span>
                <span className="grow break-words" style={{ fontWeight: 500 }}>
                  {f.title}
                </span>
              </div>
            ))}
        </Preview>
      </div>
    </>
  );
}
