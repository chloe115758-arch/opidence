import Link from "next/link";
import { EmptyCard, PageHead } from "@/components/Page";

// 리포트의 빈 상태(프로토타입). 지금 리포트 내보내기는 인사이트 화면에 있다. 이 메뉴의 내용은 9단계에서 만든다.
export default function Report() {
  return (
    <>
      <PageHead title="리포트" />
      <EmptyCard ill="logo" title="아직 내보낼 내용이 없어요" desc="인터뷰를 올리고 인사이트를 만들면 리포트를 만들 수 있어요.">
        <Link className="btn" href="/">
          인터뷰 올리기
        </Link>
      </EmptyCard>
    </>
  );
}
