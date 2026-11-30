import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadSamples, remove } from "@/app/actions";
import { EmptyCard, PageHead } from "@/components/Page";
import { TranscriptListSkeleton, UploadBoxSkeleton } from "@/components/Skeletons";
import { ActionButton, UploadForm } from "@/components/Upload";
import { Pipeline } from "@/components/Pipeline";
import { getTranscripts, getUsedLabels } from "@/lib/data";
import { getState } from "@/lib/pipeline";
import { MAX_CHARS, MAX_TRANSCRIPTS } from "@/lib/transcript";

// 인터뷰: 올리기 카드 + 올린 인터뷰 목록(프로토타입의 인터뷰 화면).
// 제목은 데이터가 없어도 바로 그린다. 로그인 세션을 확인하는 부분(남은 자리, 목록)만 Suspense 안에서 읽는다.
// 각 구역은 맨 앞에서 connection()을 기다려 "요청이 올 때 그리는 부분"임을 알린다(개발 서버의 Date.now() 경고를 없앤다).
type Params = Promise<{ id: string }>;

export default function Interviews({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="인터뷰" sub="올린 인터뷰는 모두 같은 형식으로 정리돼요." />
      <Suspense fallback={<UploadBoxSkeleton />}>
        <UploadBox params={params} />
      </Suspense>
      <Suspense fallback={null}>
        <Organize params={params} />
      </Suspense>
      <Suspense fallback={<TranscriptListSkeleton />}>
        <TranscriptList params={params} />
      </Suspense>
    </>
  );
}

// 인터뷰가 있으면 [정리 시작]을 보여 준다. 사용자가 하는 일은 올리기까지이고, 나머지는 이 버튼 하나로 AI가 만든다.
async function Organize({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const { transcripts, steps, changed } = await getState(id);
  if (transcripts.length === 0) return null;
  return (
    <section className="card">
      <div className="card-h">
        <h2>정리하기</h2>
        <Link href={`/projects/${id}/insights`} className="link">
          인사이트 보기 →
        </Link>
      </div>
      <Pipeline project={id} steps={steps} changed={changed} />
    </section>
  );
}

// [형식 보기]로 펼치는 안내. 형식 안내 팝업(프로토타입)은 2단계에서 만든다.
const guide = (
  <ul className="s13 m-0 flex list-disc flex-col gap-1 pl-5 text-fg-2">
    <li>
      txt 파일을 모든 프로젝트를 합쳐 {MAX_TRANSCRIPTS}건까지 올릴 수 있어요. 한 파일은 {MAX_CHARS.toLocaleString()}자(녹음 약 35분)까지예요.
    </li>
    <li>전화번호·이메일·주민등록번호처럼 보이는 내용이 있으면 올리기 전에 알려 드려요.</li>
    <li className="font-semibold text-fg">본문의 이름은 직접 확인해 주세요. 이름은 자동으로 찾지 못해요.</li>
    <li>줄마다 화자를 앞에 쓰면 발언 번호는 순서대로 붙어요. 예: 진행자: 질문, 참가자: 답변</li>
    <li>진행자는 진행자·인터뷰어·모더레이터·Q, 참가자는 참가자·응답자·A로 알아봐요. 진행자가 있으면 나머지 한 사람(이름 등)은 참가자로 봐요.</li>
    <li>자동으로 정리하는 것: 번호 붙이기, 시간 표시(00:01:23) 지우기, 화자 없는 줄을 앞 발언에 잇기, 머리말 줄 제외. 발언 글자는 바꾸지 않고, 정리한 내용은 저장 결과에 알려 드려요.</li>
    <li>누가 진행자인지 알 수 없는 파일(클로바노트의 “참석자 1”, 이름 등)은 저장하기 전에 화자마다 진행자와 참가자를 고르게 해요. 고르기 전에는 아무것도 저장하지 않아요.</li>
    <li>진행자 표기와 참가자 표기만 있는 파일에서 화자가 3명 이상이면 저장하지 않고 이유를 알려 드려요.</li>
    <li>이미 A-01 진행자: 질문처럼 번호가 있는 파일도 그대로 올릴 수 있어요.</li>
  </ul>
);

async function UploadBox({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  // 남은 자리는 사용자 전체 기준이다(10건 제한이 아직 프로젝트 단위가 아니다). 다른 프로젝트의 인터뷰도 자리를 쓴다.
  const [list, used] = await Promise.all([getTranscripts(id), getUsedLabels()]);
  return <UploadForm project={id} remaining={Math.max(0, MAX_TRANSCRIPTS - used.length)} empty={list.length === 0} sample={loadSamples.bind(null, id)} guide={guide} />;
}

async function TranscriptList({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const list = await getTranscripts(id);
  if (list.length === 0)
    return <EmptyCard ill="upload" title="아직 올린 인터뷰가 없어요" desc="녹음을 전사한 txt 파일을 올려 주세요. 여러 개를 한꺼번에 올릴 수 있어요." />;
  return (
    <section className="card" style={{ gap: 0, padding: "8px 24px" }}>
      <div className="card-h" style={{ padding: "16px 0" }}>
        <h2>올린 인터뷰 {list.length}건</h2>
      </div>
      <ul className="list m-0 list-none p-0">
        {list.map((t) => (
          <li key={t.label} className="row flex-wrap" style={{ padding: "14px 0" }}>
            <Link href={`/projects/${id}/interviews/${t.label}`} className="tap-y flex-none font-bold text-accent hover:underline" style={{ width: 84 }}>
              참가자 {t.label}
            </Link>
            {/* 좁은 화면에서는 인터뷰이 정보를 아랫줄로 내린다(지우기 버튼이 있어 한 줄에 다 들어가지 않는다) */}
            <span className="muted s13 min-w-0 break-words max-sm:order-last max-sm:basis-full">{t.meta || "인터뷰이 정보를 채워 주세요"}</span>
            <span className="small muted">발언 {t.total}개</span>
            {/* 지우기는 프로토타입에 없다(원문을 고칠 수 없으니 지우고 다시 올리는 길이 필요하다). 줄 맨 오른쪽에 둔다 */}
            <span className="ml-auto flex-none">
            <ActionButton
              variant="text"
              action={remove.bind(null, id, t.label)}
              confirm={`참가자 ${t.label} 인터뷰를 지울까요? 발언 ${t.total}개와, 이 발언을 쓴 근거가 함께 사라져요. 묶음은 남아요. 지우면 되돌릴 수 없어요.`}
            >
              지우기
            </ActionButton>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
