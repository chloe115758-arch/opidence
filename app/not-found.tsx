import Link from "next/link";
import { EmptyCard } from "@/components/Page";

// 없는 주소 전체. Next의 기본 영어 404 화면 대신 한국어 안내와 목록으로 돌아가는 링크를 보여 준다.
export default function NotFound() {
  return (
    <div className="app bare">
      <main>
        <div className="wrap">
          <EmptyCard ill="search" title="페이지를 찾을 수 없어요" desc="주소가 잘못됐거나, 지웠거나, 볼 수 없는 프로젝트예요. 프로젝트 목록에서 다시 시작해 주세요.">
            <Link href="/projects" className="btn sec">
              프로젝트 목록으로
            </Link>
          </EmptyCard>
        </div>
      </main>
    </div>
  );
}
