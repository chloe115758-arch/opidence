import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCard, PageHead } from "@/components/Page";
import { Search } from "@/components/Search";
import { SearchSkeleton } from "@/components/Skeletons";
import { getPendingIndex, getRemainingSearches, getTranscripts } from "@/lib/data";

// 제목과 설명은 바로 그리고, 주소의 ?view=와 로그인 세션을 읽는 부분은 Suspense 안에서 한다.
export default function Ask({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return (
    <>
      <PageHead title="검색 · 찾기" sub="전사본에 있는 내용만 답해요." />
      <Suspense fallback={<SearchSkeleton />}>
        <AskBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AskBody({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await connection();
  const sp = await searchParams;
  // 기본은 요약 문장 옆 번호가 보이는 화면(B). ?view=a는 번호를 숨기는 비교용 화면이다(사용성 테스트).
  const view = sp.view === "a" ? "a" : "b";

  const [transcripts, remaining, pendingIndex] = await Promise.all([getTranscripts(), getRemainingSearches(), getPendingIndex()]);
  if (transcripts.length > 0) return <Search remaining={remaining} disabled={false} pendingIndex={pendingIndex} view={view} />;

  return (
    <EmptyCard ill="search" title="찾을 전사본이 없어요" desc="인터뷰를 올리면 여기서 질문으로 근거를 찾을 수 있어요.">
      <Link href="/" className="btn">
        인터뷰 올리기
      </Link>
    </EmptyCard>
  );
}
