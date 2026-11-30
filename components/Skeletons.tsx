import type { ReactNode } from "react";
import { EXAMPLES } from "./examples";

// 로딩 자리(뼈대). 두 가지 원칙을 지킨다.
// 1) 회색(중립색)만 쓴다. 파란색(강조색)은 근거를 뜻하므로 로딩 자리에 쓰지 않는다.
// 2) 실제 내용과 같은 크기를 잡는다. Bone은 children을 보이지 않게 그려 크기만 빌리고 그 위에 회색 막대를 얹는다.
//    그래서 내용이 들어와도 아래 요소가 밀려 내려가지 않는다. 움직임을 줄인 설정에서는 깜빡이지 않는다.
export function Bone({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative inline-block max-w-full align-top ${className}`}>
      <span className="invisible">{children}</span>
      <span className="absolute inset-0 rounded-md bg-fill motion-safe:animate-pulse" />
    </span>
  );
}

// 스크린 리더에는 "불러오는 중"만 알린다(막대는 읽지 않는다).
const Status = ({ label }: { label: string }) => <span className="sr-only">{label}</span>;

// 올리기 카드. components/Upload.tsx의 UploadForm과 같은 구조를 써서 같은 높이를 잡는다(구조를 바꾸면 이쪽도 맞춘다).
export function UploadBoxSkeleton() {
  return (
    <section role="status" aria-busy="true" className="card">
      <Status label="올리기 칸을 불러오는 중…" />
      <div className="tabs">
        <Bone>
          <span className="chip">전사본 올리기</span>
        </Bone>
        <Bone>
          <span className="chip">녹음 올리기</span>
        </Bone>
      </div>
      <div className="dz">
        <Bone>여기에 txt 파일을 끌어다 놓거나 아래 버튼으로 고르세요</Bone>
        <Bone className="small">9건 더 올릴 수 있어요 · 여러 개를 한꺼번에 올릴 수 있어요</Bone>
        <Bone>
          <span className="btn">파일 선택</span>
        </Bone>
      </div>
    </section>
  );
}

// 올린 인터뷰 목록. app/(project)/page.tsx의 목록과 같은 행 구조를 쓴다. 목록이 화면의 맨 아래라 행 수가 달라도 아래 요소는 밀리지 않는다.
export function TranscriptListSkeleton() {
  return (
    <section role="status" aria-busy="true" className="card" style={{ gap: 0, padding: "8px 24px" }}>
      <Status label="인터뷰 목록을 불러오는 중…" />
      <div className="card-h" style={{ padding: "16px 0" }}>
        <h2>
          <Bone>올린 인터뷰 8건</Bone>
        </h2>
      </div>
      <div className="list">
        {[0, 1, 2].map((i) => (
          <div key={i} className="row" style={{ padding: "14px 0" }}>
            <Bone>
              <b>참가자 A</b>
            </Bone>
            <Bone className="s13">가상 | 20대 후반 | 직장인 | 이용 빈도: 주 5회</Bone>
          </div>
        ))}
      </div>
    </section>
  );
}

// 인사이트의 묶음 카드. app/(project)/insights/page.tsx의 카드와 같은 구조를 쓴다. 카드가 화면 맨 아래라 개수와 길이가 달라도 아래 요소는 밀리지 않는다.
export function InsightListSkeleton() {
  return (
    <>
      {[0, 1].map((i) => (
        <section key={i} role="status" aria-busy="true" className="card">
          <Status label="묶음을 불러오는 중…" />
          <div className="row">
            <Bone>
              <b style={{ fontSize: 18 }}>묶음 제목이 들어올 자리예요</b>
            </Bone>
          </div>
          <Bone className="block w-full">묶음 요약이 들어올 자리예요. 비슷한 발언을 묶은 두 문장 정도의 요약이에요.</Bone>
          <Bone className="s13">참가자 3명 (A, C, E) · 근거 4개</Bone>
        </section>
      ))}
    </>
  );
}

// 검색 · 찾기의 입력 줄과 예시. components/Search.tsx의 위쪽과 같은 구조를 쓴다.
export function SearchSkeleton() {
  return (
    <div role="status" aria-busy="true" style={{ display: "contents" }}>
      <Status label="검색 화면을 불러오는 중…" />
      <div className="row">
        <Bone className="block flex-1" >
          <span className="block" style={{ padding: "12px 16px", border: "1px solid transparent" }}>예: 이용하면서 불편했던 점은 무엇인가요?</span>
        </Bone>
        <Bone>
          <span className="btn">찾기</span>
        </Bone>
      </div>
      <div className="flow">
        {EXAMPLES.map((x) => (
          <Bone key={x}>
            <span className="chip">{x}</span>
          </Bone>
        ))}
      </div>
      <Bone className="small">오늘 남은 검색 30회 · 하루 30회예요. 자정에 다시 채워져요</Bone>
    </div>
  );
}

// 원문 보기. app/(project)/transcripts/[label]/page.tsx와 같은 구조를 쓴다.
export function TranscriptSkeleton() {
  return (
    <div role="status" aria-busy="true" style={{ display: "contents" }}>
      <Status label="인터뷰를 불러오는 중…" />
      <div className="head">
        <div>
          <h1>
            <Bone>참가자 A</Bone>
          </h1>
          <p>
            <Bone>발언 16개 · 가상 | 20대 후반 | 직장인 | 이용 빈도: 주 5회</Bone>
          </p>
        </div>
      </div>
      <section className="card">
        <div className="card-h">
          <h2>
            <Bone>원문</Bone>
          </h2>
        </div>
        <div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="tline">
              <Bone className="block w-full">출퇴근할 때 거의 매일 써요. 집에서 지하철역까지 걸으면 15분인데 자전거로 가면 5분이면 가니까요.</Bone>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
