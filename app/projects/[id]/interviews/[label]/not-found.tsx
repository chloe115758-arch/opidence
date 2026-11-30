import Link from "next/link";
import { EmptyCard } from "@/components/Page";

// 없는 인터뷰 주소나 지운 인터뷰. 오류가 아니라 정상 상태라 오류 색을 쓰지 않고 돌아가는 길을 준다.
// (이 화면은 주소의 프로젝트 id를 받지 못해 프로젝트 목록으로 보낸다. 왼쪽 메뉴의 "인터뷰"로도 돌아갈 수 있다.)
export default function TranscriptNotFound() {
  return (
    <EmptyCard ill="search" title="이 인터뷰를 찾을 수 없어요" desc="주소가 잘못됐거나 이미 지운 인터뷰예요. 왼쪽 메뉴의 인터뷰에서 다시 골라 주세요.">
      <Link href="/projects" className="btn sec">
        프로젝트 목록으로
      </Link>
    </EmptyCard>
  );
}
