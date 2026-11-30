import Link from "next/link";
import type { Checked } from "@/lib/evidence";

// 인용 카드(.quote). 문장은 AI 출력이 아니라 저장된 원문에서 ID로 찾아 보여 준다. 왼쪽 파란 세로 띠는 인용 표시다.
// checked는 원문 대조를 거친 결과다(lib/evidence.ts). 이 카드는 대조하지 않고 그 결과만 그린다.
// n을 주면 번호가 붙고, 답변 문장의 번호 링크(#cite-n)가 이 카드를 가리킨다. 번호를 눌러 선택된 카드(:target)는 테두리로 강조한다.
export function Quote({ project, checked, n }: { project: string; checked: Checked; n?: number }) {
  const { id } = checked;
  const anchor = n ? `cite-${n}` : undefined;

  // "근거 없음"은 오류가 아니라 정상 상태다. 오류 색을 쓰지 않고 중립 색으로 둔다.
  if (checked.status !== "verified") {
    return (
      <div id={anchor} className="min-w-0 scroll-mt-6 rounded-lg border border-dashed border-line bg-fill px-4 py-3.5">
        <span className="pill p-wait">근거 없음</span>
        <p className="mt-2 break-words text-fg-2">
          {checked.status === "moderator" ? `진행자 발언(${id})은 근거로 쓰지 않아요.` : `AI가 연결한 발언(${id})이 원문에 없어요.`}
        </p>
      </div>
    );
  }

  const u = checked.utterance;
  return (
    <div id={anchor} className="quote min-w-0 scroll-mt-6 target:outline-2 target:outline-accent">
      <div className="q">
        <p>“{u.text}”</p>
        <div className="row s13 flex-wrap">
          <span className="muted small">
            {n && <span className="mr-2 rounded-md bg-accent px-1.5 py-0.5 font-semibold text-on-accent">{n}</span>}
            참가자 {u.label} · {u.id}
          </span>
          <Link className="link tap-y" href={`/projects/${project}/interviews/${u.label}?u=${u.id}#${u.id}`}>
            원문 보기 →
          </Link>
        </div>
      </div>
    </div>
  );
}
