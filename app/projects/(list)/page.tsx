import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeleteProject, RenameProject } from "@/components/DeleteProject";
import { EmptyCard, PageHead } from "@/components/Page";
import { Bone } from "@/components/Skeletons";
import { getProjects } from "@/lib/data";

// 제목과 버튼은 바로 그리고, 로그인 세션을 읽는 목록만 Suspense 안에서 읽는다.
export default function Projects() {
  return (
    <>
      <PageHead title="프로젝트" sub="리서치 하나에 프로젝트 하나를 만들어요.">
        <Link href="/projects/new" className="btn">
          새 프로젝트
        </Link>
      </PageHead>
      <Suspense
        fallback={
          <div role="status" aria-busy="true" className="pgrid">
            <span className="sr-only">프로젝트를 불러오는 중…</span>
            <div className="pcard">
              <Bone>프로젝트 이름이 들어갈 자리예요</Bone>
              <Bone className="s13">리서치 목적이 들어갈 자리예요</Bone>
            </div>
          </div>
        }
      >
        <ProjectList />
      </Suspense>
    </>
  );
}

async function ProjectList() {
  await connection();
  const list = await getProjects();
  if (list.length === 0)
    return (
      <EmptyCard ill="logo" title="아직 프로젝트가 없어요" desc="프로젝트를 만들고 인터뷰를 올리면 주제별로 묶고 원문 근거를 붙여 드려요.">
        <Link href="/projects/new" className="btn">
          첫 프로젝트 만들기
        </Link>
      </EmptyCard>
    );
  return (
    <ul className="pgrid m-0 list-none p-0">
      {list.map((p) => (
        <li key={p.id} className="relative min-w-0">
          <Link href={`/projects/${p.id}`} className="pcard h-full" style={{ paddingRight: 96 }}>
            <b className="break-words" style={{ fontSize: 16 }}>
              {p.name}
            </b>
            <span className="muted s13 break-words">{p.purpose || "리서치 목적을 아직 쓰지 않았어요"}</span>
            <span className="small muted">
              인터뷰 {p.interviews}건 · 가설 {p.hypotheses}개
            </span>
          </Link>
          {/* 카드 전체가 링크라 이름 고치기·삭제 단추는 링크 밖에 둔다 */}
          <RenameProject id={p.id} name={p.name} />
          <DeleteProject id={p.id} name={p.name} />
        </li>
      ))}
    </ul>
  );
}
