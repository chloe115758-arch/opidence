import type { Evidence } from "@/lib/results";
import { Quote } from "./Quote";

// 근거 한 줄: "참가자 3명 (A, C, E) · 근거 4개". 인정된 근거가 없으면 "근거 없음"(오류가 아니라 정상 상태).
export function EvidenceLine({ evidence, label = "근거" }: { evidence: Evidence; label?: string }) {
  if (evidence.verified.length === 0) return <span className="pill p-wait">{label} 없음</span>;
  return (
    <span className="s13 muted">
      참가자 {evidence.participants.length}명 ({evidence.participants.join(", ")}) · {label} {evidence.verified.length}개
    </span>
  );
}

// 인용 카드 목록. 문장은 저장된 결과가 아니라 원문에서 번호로 읽어 온 것이다. 걸러 낸 번호는 수만 알린다.
export function Quotes({ project, evidence, max }: { project: string; evidence: Evidence; max?: number }) {
  const shown = max ? evidence.verified.slice(0, max) : evidence.verified;
  return (
    <>
      {shown.map((c) => (
        <Quote key={c.id} project={project} checked={c} />
      ))}
      {max !== undefined && evidence.verified.length > max && <span className="small muted">인용 {evidence.verified.length - max}개가 더 있어요.</span>}
      {evidence.dropped > 0 && <span className="small muted">인정하지 않은 근거 {evidence.dropped}개(원문에 없는 번호나 진행자 발언)는 뺐어요.</span>}
    </>
  );
}
