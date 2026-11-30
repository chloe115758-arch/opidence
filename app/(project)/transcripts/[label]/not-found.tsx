import Link from "next/link";
import { EmptyCard } from "@/components/Page";

// 없는 인터뷰 주소(/transcripts/Z)나 지운 인터뷰. 오류가 아니라 정상 상태라 오류 색을 쓰지 않고 목록으로 돌아가는 길을 준다.
export default function TranscriptNotFound() {
  return (
    <EmptyCard ill="search" title="이 인터뷰를 찾을 수 없어요" desc="주소가 잘못됐거나 이미 지운 인터뷰예요. 인터뷰 목록에서 다시 골라 주세요.">
      <Link href="/" className="btn sec">
        인터뷰 목록으로 돌아가기
      </Link>
    </EmptyCard>
  );
}
