"use client";

// 요약 문장 옆에 붙는 번호 [n]. 누르면 같은 번호의 인용 카드를 선택한다.
export function CiteLink({ n }: { n: number }) {
  return (
    <a
      href={`#cite-${n}`}
      aria-label={`근거 ${n} 보기`}
      className="link tap-y ml-1"
      onClick={(e) => {
        e.preventDefault();
        const { scrollX, scrollY } = window;
        location.hash = `cite-${n}`; // 선택 강조(:target)는 주소의 #이 바뀌어야 켜진다
        window.scrollTo(scrollX, scrollY); // 브라우저가 카드를 화면 맨 위로 끌어올린 것을 되돌린다
        // 카드가 이미 보이면 움직이지 않고, 안 보일 때만 보일 만큼 움직인다
        document.getElementById(`cite-${n}`)?.scrollIntoView({ block: "nearest" });
      }}
    >
      [{n}]
    </a>
  );
}
