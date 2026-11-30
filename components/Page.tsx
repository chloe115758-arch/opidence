import Link from "next/link";
import type { ReactNode } from "react";
import { ILL } from "./illust";

// 페이지 머리줄: 제목 + 설명 + 오른쪽 버튼(프로토타입의 head()).
export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="head">
      <div className="min-w-0">
        <h1 className="break-words">{title}</h1>
        {sub && <p className="break-words">{sub}</p>}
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

// 잠금 화면(페르소나, 기능 도출, 결론)의 내용. 칩은 실제 상태다: 인터뷰와 인사이트가 있는지에 따라 문구와 버튼이 달라진다.
// topic은 조사를 붙인 이름이다(예: "페르소나는").
// base는 프로젝트 주소(/projects/[id])다.
export function LockedCard({ base, title, topic, interviews, insights }: { base: string; title: string; topic: string; interviews: number; insights: number }) {
  const step = interviews === 0 ? "interviews" : insights === 0 ? "insights" : "soon";
  return (
    <EmptyCard
      ill="logo"
      title={step === "interviews" ? "먼저 인터뷰를 올려 주세요" : step === "insights" ? "먼저 인사이트를 만들어 주세요" : `${topic} 아직 준비 중이에요`}
      desc={
        step === "soon"
          ? "인터뷰와 인사이트는 준비됐어요. 이 메뉴는 다음 단계에서 열려요."
          : `${topic} 인사이트의 근거를 바탕으로 만들어요. ${step === "interviews" ? "인터뷰를 올리고 인사이트를 만들면" : "인사이트가 생기면"} 여기서 만들 수 있어요.`
      }
      extra={
        <div className="flow">
          <span className="chip" aria-pressed={interviews > 0}>
            {interviews > 0 ? "인터뷰 완료" : "인터뷰 필요"}
          </span>
          <span className="chip" aria-pressed={insights > 0}>
            {insights > 0 ? "인사이트 완료" : "인사이트 필요"}
          </span>
          <span className="chip">{title}</span>
        </div>
      }
    >
      {step === "interviews" && (
        <Link className="btn" href={`${base}/interviews`}>
          인터뷰 올리기
        </Link>
      )}
      {step === "insights" && (
        <Link className="btn sec" href={`${base}/insights`}>
          인사이트로 가기
        </Link>
      )}
    </EmptyCard>
  );
}
