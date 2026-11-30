import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageHead } from "@/components/Page";
import { ScrollToHash } from "@/components/ScrollToHash";
import { getTranscriptByLabel } from "@/lib/data";

type Props = { params: Promise<{ id: string; label: string }>; searchParams: Promise<{ u?: string }> };

// 이 화면은 주소(params, searchParams)와 로그인 세션을 읽어야 그려지므로 "바로 보이는지" 검사(instant)는 건너뛴다.
// 안쪽에 Suspense를 두지 않는 이유: 인용 카드의 #발언번호 링크가 앱 안 이동에서도 해당 발언으로 스크롤되려면 본문이
// loading.tsx 경계 하나만 거쳐야 한다. 안쪽 Suspense를 두면 스크롤이 맨 위에 머문다(측정으로 확인). 경고 하나보다 근거로 가는 길이 먼저다.
export const instant = false;

// 인터뷰 상세의 원문(프로토타입의 원문 카드). 인터뷰이 정보는 2단계, 인터뷰 요약은 4단계에서 더한다.
export default async function TranscriptPage({ params, searchParams }: Props) {
  await connection(); // 요청이 올 때 그리는 화면임을 알린다(로그인 세션 확인의 Date.now() 경고를 없앤다)
  const { id, label } = await params;
  const { u: highlighted } = await searchParams;
  const transcript = /^[A-Z]$/.test(label) ? await getTranscriptByLabel(id, label) : null;
  if (!transcript) notFound();

  return (
    <>
      <ScrollToHash />
      <PageHead title={`참가자 ${transcript.label}`} sub={[`발언 ${transcript.utterances.length}개`, transcript.meta].filter(Boolean).join(" · ")}>
        <Link href={`/projects/${id}/interviews`} className="btn sec">
          목록으로
        </Link>
      </PageHead>

      <section className="card">
        <div className="card-h">
          <h2>원문</h2>
        </div>
        <ol className="m-0 list-none p-0">
          {transcript.utterances.map((u) => {
            const on = u.id === highlighted;
            const participant = u.role === "participant";
            return (
              // id는 인용 카드 링크(#A-04)가 스크롤할 위치다
              <li key={u.id} id={u.id} className={`tline scroll-mt-20 ${participant ? "" : "mod"} ${on ? "hl" : ""}`}>
                <span className="id">{u.id}</span>
                <span className="who">{participant ? "참가자" : "진행자"}</span>
                <span className="tx">
                  {on && <span className="sr-only">인용된 발언: </span>}
                  {u.text}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
