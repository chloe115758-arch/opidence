import Link from "next/link";
import type { ReactNode } from "react";
import { ILL } from "./illust";

// 페이지 머리줄: 제목 + 설명 + 오른쪽 버튼(프로토타입의 head()).
export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="acts">{children}</div>}
    </div>
  );
}

// 빈 상태·잠금 카드: 캐릭터 + 제목 + 설명 + (칩 줄) + 버튼(프로토타입의 emptyCard()).
export function EmptyCard({ ill, title, desc, extra, children }: { ill: keyof typeof ILL; title: string; desc: string; extra?: ReactNode; children?: ReactNode }) {
  return (
    <section className="card empty">
      {/* 그림은 저장소 안의 고정된 SVG 문자열이다(사용자 입력이 아니다) */}
      <span aria-hidden="true" style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: ILL[ill] }} />
      <h3>{title}</h3>
      <p>{desc}</p>
      {extra}
      {children && (
        <div className="acts" style={{ justifyContent: "center" }}>
          {children}
        </div>
      )}
    </section>
  );
}

// 잠금 화면(페르소나, 기능 도출, 결론): 인사이트가 먼저 있어야 한다. 칩은 순서를 보여 주는 표시다(지금은 실제 상태와 이어져 있지 않다).
export function Locked({ title, what }: { title: string; what: string }) {
  return (
    <>
      <PageHead title={title} />
      <EmptyCard
        ill="logo"
        title="먼저 인사이트를 만들어 주세요"
        desc={`${what} 인사이트의 근거를 바탕으로 만들어요. 인사이트가 생기면 여기서 바로 만들 수 있어요.`}
        extra={
          <div className="flow">
            <span className="chip" aria-pressed="true">인터뷰 완료</span>
            <span className="chip">인사이트 필요</span>
            <span className="chip">{title}</span>
          </div>
        }
      >
        <Link className="btn sec" href="/insights">
          인사이트로 가기
        </Link>
      </EmptyCard>
    </>
  );
}
