import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Jobs } from "@/components/Jobs";
import { Sidebar } from "@/components/Sidebar";
import { getProject } from "@/lib/data";

// 이 아래 화면의 서버 액션(AI 호출 한 단계)이 쓸 수 있는 최대 시간(초). AI 호출의 제한 시간(120초, lib/ai/generate.ts)에 맞춘다.
export const maxDuration = 150;

// 프로젝트 화면의 틀: 왼쪽 사이드바 240px(프로젝트 이름 + 메뉴 8개) + 본문(최대 1160px). 960px 이하에서는 사이드바가 위쪽 가로 메뉴가 된다(globals.css).
export default function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  return (
    // Jobs: AI 작업을 이 틀에서 실행한다. 메뉴를 옮겨도 틀은 남으므로 정리 중에 다른 메뉴로 가도 계속된다.
    <Jobs>
    <div className="app">
      <Sidebar
        name={
          // 프로젝트 이름은 로그인 세션을 읽어야 알 수 있어 Suspense 안에서 그린다
          <Suspense fallback={null}>
            <ProjectName params={params} />
          </Suspense>
        }
      />
      <main>
        <div className="wrap">{children}</div>
      </main>
    </div>
    </Jobs>
  );
}

// 없는 프로젝트, 남의 프로젝트(RLS가 가린다), 모양이 틀린 id는 모두 "찾을 수 없어요" 화면으로 보낸다.
async function ProjectName({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const project = await getProject((await params).id);
  if (!project) notFound();
  return <span className="break-words">{project.name}</span>;
}
