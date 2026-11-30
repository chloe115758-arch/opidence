import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Bone } from "@/components/Skeletons";
import { getProject, getResults, getTranscripts } from "@/lib/data";
import type { Bodies } from "@/lib/results";

type Params = Promise<{ id: string }>;

// 프로젝트 홈. 제목이 프로젝트 이름이라 화면 전체가 로그인 세션을 읽은 뒤에 그려진다.
// 대시보드(진행 현황, 가설 판정, 가장 많이 나온 답변)는 6단계에서 만든다. 지금은 건수와 각 메뉴로 가는 링크만 둔다.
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

async function Body({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const [transcripts, results] = await Promise.all([getTranscripts(id), getResults(id)]);
  const insights = (results.insights?.body as Bodies["insights"] | undefined)?.items ?? [];
  const base = `/projects/${id}`;
  const filled = project.purpose || project.hypotheses.length > 0;

  return (
    <>
      <PageHead title={project.name} sub={project.purpose ? `리서치 목적 · ${project.purpose}` : "리서치 목적과 가설은 나중에 정해도 돼요."}>
        <Link href={`${base}/edit`} className="btn sec">
          목적·가설 {filled ? "고치기" : "쓰기"}
        </Link>
      </PageHead>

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

      {transcripts.length === 0 ? (
        <EmptyCard ill="logo" title="첫 인터뷰를 올려 시작해 보세요" desc="인터뷰 전사본을 올리면 비슷한 발언을 주제별로 묶어 인사이트를 만들고, 질문으로 원문 근거를 찾을 수 있어요.">
          <Link className="btn" href={`${base}/interviews`}>
            인터뷰 올리기
          </Link>
        </EmptyCard>
      ) : (
        <section className="card">
          <div className="card-h">
            <h2>
              인터뷰 {transcripts.length}건 · 인사이트 {insights.length}개
            </h2>
          </div>
          <div className="acts">
            <Link className="btn sec" href={`${base}/interviews`}>
              인터뷰
            </Link>
            <Link className="btn sec" href={`${base}/insights`}>
              인사이트
            </Link>
            <Link className="btn sec" href={`${base}/ask`}>
              검색 · 찾기
            </Link>
            <Link className="btn sec" href={`${base}/report`}>
              리포트
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
