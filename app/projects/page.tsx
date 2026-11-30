import { FallbackView, FallbackViewContent, FallbackViewText, Typography } from "@montage-ui/core";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogoMark } from "@/components/Logo";
import { Bone } from "@/components/Skeletons";
import { getProjects } from "@/lib/data";

const newLink = "tap inline-flex items-center rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90";

// 제목과 버튼은 바로 그리고, 로그인 세션을 읽는 목록만 Suspense 안에서 읽는다(app/page.tsx와 같은 방식).
export default function Projects() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Typography as="h1" variant="title3" weight="bold" display="block">
            프로젝트
          </Typography>
          <p className="mt-2 text-fg-2">리서치 하나에 프로젝트 하나를 만들어요.</p>
        </div>
        <Link href="/projects/new" className={newLink}>
          새 프로젝트
        </Link>
      </div>
      <Suspense
        fallback={
          <div role="status" aria-busy="true" className="rounded-2xl border border-line bg-surface p-6">
            <span className="sr-only">프로젝트를 불러오는 중…</span>
            <Bone>프로젝트 이름이 들어갈 자리예요</Bone>
          </div>
        }
      >
        <ProjectList />
      </Suspense>
    </div>
  );
}

async function ProjectList() {
  await connection();
  const list = await getProjects();
  if (list.length === 0)
    return (
      <section className="flex justify-center rounded-2xl border border-dashed border-line-strong px-5">
        <FallbackView padding="compact">
          <FallbackViewContent>
            <LogoMark size={40} className="mx-auto mb-3" />
            <FallbackViewText title="아직 프로젝트가 없어요" description="프로젝트를 만들고 인터뷰를 올리면 주제별로 묶고 원문 근거를 붙여 드려요." />
          </FallbackViewContent>
          <div className="mt-4 flex justify-center">
            <Link href="/projects/new" className={newLink}>
              첫 프로젝트 만들기
            </Link>
          </div>
        </FallbackView>
      </section>
    );
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {list.map((p) => (
        // 프로젝트 안 화면(홈, 인터뷰…)은 다음 단계에서 만든다. 그때 카드를 링크로 바꾼다.
        <li key={p.id} className="min-w-0 space-y-1 rounded-2xl border border-line bg-surface p-6">
          <p className="break-words font-semibold text-fg">{p.name}</p>
          <p className="break-words text-sm text-fg-2">{p.purpose || "리서치 목적을 아직 쓰지 않았어요"}</p>
          <p className="text-xs text-fg-3">
            인터뷰 {p.interviews}건 · 가설 {p.hypotheses}개
          </p>
        </li>
      ))}
    </ul>
  );
}
