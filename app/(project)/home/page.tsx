import Link from "next/link";
import { EmptyCard, PageHead } from "@/components/Page";

// 홈의 빈 상태(프로토타입). 대시보드 내용은 6단계에서 만든다.
export default function Home() {
  return (
    <>
      <PageHead title="홈" sub="리서치 목적과 가설은 나중에 정해도 돼요." />
      <EmptyCard ill="logo" title="첫 인터뷰를 올려 시작해 보세요" desc="인터뷰 전사본이나 녹음을 올리면 정리, 인사이트, 페르소나, 결론까지 차례로 만들어 드려요.">
        <Link className="btn" href="/">
          인터뷰 올리기
        </Link>
      </EmptyCard>
    </>
  );
}
