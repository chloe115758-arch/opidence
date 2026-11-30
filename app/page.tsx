import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ILL } from "@/components/illust";
import { SCENE_SVG } from "@/components/scenes";
import { TypePill } from "@/components/ThemeType";

export const metadata: Metadata = {
  title: "Opidence",
  description: "전사본만 올리면 가설 확인부터 인사이트, 페르소나, 아이디어, 컨셉까지 이어서 정리해요. 모든 결과에는 원문 근거가 붙어요.",
};

// 서비스 소개(랜딩). 사이드바 없는 넓은 페이지이고, 로그인 세션을 읽지 않아 정적으로 그려진다. [시작하기]는 프로젝트 목록(/projects)으로 간다.
// 화면 캡처 대신 실제 화면을 단순화한 그림(카드·포스트잇·칩)을 쓴다. 그림 안의 줄은 글자 자리만 나타내는 막대이고, 지어낸 숫자는 넣지 않는다.
// 캐릭터 그림이 밝은 바탕용 고정 색이라, 이 페이지는 OS가 어두운 화면이어도 밝은 화면으로 그린다(globals.css의 .landing).

// 캐릭터: 전사본 든 모습(upload), 말풍선 묶는 모습(group), 돋보기 모습(search)
const Character = ({ name, className }: { name: keyof typeof ILL; className?: string }) => <span aria-hidden="true" className={`lchar ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: ILL[name] }} />;
// 글자 자리를 나타내는 막대
const Bar = ({ w, tone }: { w: string; tone?: "strong" }) => <span className={`lbar ${tone ?? ""}`} style={{ width: w }} />;
// 단순화한 화면 그림의 틀. 보조 기술에는 한 줄 설명만 읽어 준다.
const Mock = ({ label, children, style }: { label: string; children: ReactNode; style?: CSSProperties }) => (
  <div className="lmock" role="img" aria-label={label} style={style}>
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3">
      {children}
    </div>
  </div>
);

const WHO = ["인터뷰는 끝났는데 정리할 엄두가 안 나는 디자이너·리서처", "AI 요약을 썼지만 “누가 그런 말을 했지?”에 답하기 어려웠던 분", "가설이 맞았는지, 다음에 무엇을 만들지 빠르게 정해야 하는 팀"];

const TRUST = [
  ["인용은 지어내지 않아요", "AI는 발언 번호만 고르고, 화면의 인용은 원문에서 그대로 가져와요. 없는 번호와 진행자 발언은 근거로 쓰지 않아요."],
  ["모르면 모른다고 해요", "근거가 부족하면 “근거 부족”, 찾지 못하면 “찾지 못했어요”라고 보여 줘요."],
  ["장점도 숨기지 않아요", "불편만 골라 묶지 않고, 이용자가 좋아한 점은 “지켜야 할 강점”으로 남겨요."],
  ["판단은 사람이 해요", "AI는 아이디어를 넓게 펼치고, 무엇을 고를지는 디자이너가 정해요."],
];

const LIMITS = ["지금은 텍스트 전사본(txt)만 올릴 수 있어요. 녹음 파일, 여러 명이 함께한 인터뷰, 설문 분석은 준비 중이에요.", "AI 결과는 돌릴 때마다 조금씩 달라질 수 있어요. 그래서 모든 결과에 근거와 [수정]을 붙였어요.", "전사본 속 이름과 연락처는 올리기 전에 직접 확인해 주세요."];

// 무엇을 만들어 주나요: 왼쪽 목차(넓은 화면에서 따라온다)와 오른쪽 내용이 같은 순서다
const FEATURES: { id: string; title: string; desc: string; mock: ReactNode }[] = [
  {
    id: "answers",
    title: "가장 많이 나온 답변",
    desc: "발언마다 짧은 이름표(코드)를 붙이고, 비슷한 것끼리 묶어 테마로 만들어요. 불편·니즈·장점으로 나눠 보여 주고, 포스트잇 보드로도 볼 수 있어요.",
    mock: (
      <Mock label="테마마다 한 열, 코드마다 포스트잇 하나인 보드를 단순화한 그림">
        <div className="grid grid-cols-3 gap-3">
          {(["pain", "need", "strength"] as const).map((type, i) => (
            <div key={type} className="flex min-w-0 flex-col gap-2">
              <Bar w="80%" tone="strong" />
              <span>
                <TypePill type={type} />
              </span>
              {[0, 1, 2].slice(0, 3 - i).map((k) => (
                <span key={k} className={`lnote note-${i + 1}`}>
                  <Bar w={k % 2 ? "60%" : "85%"} tone="strong" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </Mock>
    ),
  },
  {
    id: "hypotheses",
    title: "가설 확인",
    desc: "인터뷰 전에 세운 가설이 맞았는지 일치·불일치·근거 부족으로 알려 줘요. 판정은 원문과 대조된 참가자 수로 정해요.",
    mock: (
      <Mock label="가설마다 일치, 불일치, 근거 부족 판정이 붙은 목록을 단순화한 그림">
        {[
          ["p-agree", "일치"],
          ["p-disagree", "불일치"],
          ["p-wait", "근거 부족"],
        ].map(([pill, text], i) => (
          <div key={text} className="lrowm">
            <span className={`pill ${pill}`}>{text}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bar w={["90%", "75%", "82%"][i]} tone="strong" />
              <Bar w={["55%", "62%", "40%"][i]} />
            </span>
          </div>
        ))}
      </Mock>
    ),
  },
  {
    id: "personas",
    title: "페르소나",
    desc: "인물형, 행동 유형, 상황별 할 일(4컷 스토리보드) 세 가지 방식으로 정리해요.",
    mock: (
      <Mock label="세 가지 방식을 고르는 칩과 4컷 스토리보드를 단순화한 그림">
        <div className="flex flex-wrap gap-2">
          <span className="chip">인물형</span>
          <span className="chip">행동 유형</span>
          <span className="chip" aria-selected="true">
            상황별 할 일
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 min-[561px]:grid-cols-4">
          {(["hurry", "phone", "missing", "done"] as const).map((scene) => (
            <span key={scene} className="lcut">
              <span className="lcut-pic" dangerouslySetInnerHTML={{ __html: SCENE_SVG[scene] }} />
              <span className="flex flex-col gap-1.5 p-2.5">
                <Bar w="90%" tone="strong" />
                <Bar w="60%" />
              </span>
            </span>
          ))}
        </div>
      </Mock>
    ),
  },
  {
    id: "concepts",
    title: "아이디어와 컨셉",
    desc: "해결할 질문마다 아이디어를 넓게 펼치고, 마음에 드는 아이디어에 ★를 주면 크기가 다른 컨셉 3개(지금 바로 / 다음 단계 / 나중에)로 만들어요.",
    mock: (
      <Mock label="★를 준 아이디어 포스트잇과 크기가 다른 컨셉 카드 3개를 단순화한 그림">
        <div className="grid grid-cols-3 gap-2">
          {[true, false, true].map((star, i) => (
            <span key={i} className={`lnote note-${i + 4}`}>
              <Bar w={i === 1 ? "65%" : "85%"} tone="strong" />
              <b className="self-end" style={{ fontSize: 16, lineHeight: 1, opacity: star ? 1 : 0.4 }}>
                {star ? "★" : "☆"}
              </b>
            </span>
          ))}
        </div>
        <div className="grid gap-2 min-[561px]:grid-cols-3">
          {["지금 바로", "다음 단계", "나중에"].map((size, i) => (
            <span key={size} className="lmini">
              <span className="pill p-done self-start">{size}</span>
              <Bar w="80%" tone="strong" />
              <Bar w={["95%", "70%", "85%"][i]} />
              <Bar w={["60%", "85%", "50%"][i]} />
            </span>
          ))}
        </div>
      </Mock>
    ),
  },
  {
    id: "report",
    title: "결론과 리포트",
    desc: "문제 정의, 핵심 인사이트, 제안, 지켜야 할 강점, 한계를 한 장에 정리하고 Markdown으로 내보내요.",
    mock: (
      <Mock label="다섯 항목으로 된 결론 한 장과 Markdown 내보내기를 단순화한 그림">
        <div className="flex items-center justify-between gap-2">
          <Bar w="30%" tone="strong" />
          <span className="chip" style={{ padding: "4px 12px", fontSize: 12 }}>
            Markdown
          </span>
        </div>
        {["문제 정의", "핵심 인사이트", "제안", "지켜야 할 강점", "한계"].map((label, i) => (
          <div key={label} className="lrowm">
            <b className="small flex-none" style={{ width: 96 }}>
              {label}
            </b>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bar w={["92%", "80%", "86%", "64%", "72%"][i]} />
            </span>
          </div>
        ))}
      </Mock>
    ),
  },
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="lnav">
        <div className="lwrap flex items-center justify-between gap-4">
          <Link href="/" className="lbrand" aria-label="Opidence 첫 화면">
            <span aria-hidden="true" className="lbrand-ch" dangerouslySetInnerHTML={{ __html: ILL.logo }} />
            Opidence
          </Link>
          <nav aria-label="소개 메뉴" className="flex items-center gap-1">
            <a href="#how" className="llink max-[860px]:hidden">
              어떻게 작동하나요
            </a>
            <a href="#what" className="llink max-[860px]:hidden">
              무엇을 만들어 주나요
            </a>
            <a href="#trust" className="llink max-[860px]:hidden">
              믿을 수 있게 만든 장치
            </a>
            <Link href="/projects" className="btn sm ml-2">
              시작하기
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. 첫 화면 */}
        <section className="lhero">
          <div className="lwrap lhero-in">
            <h1>
              리서치의 A to Z
              <br />
              <em>Opidence</em>로
              <br />
              빠르고 똑똑하게
            </h1>
            {/* 대표 캐릭터 셋을 오른쪽에 지그재그로: 아래로 갈수록 커지고, 맨 아래 가장 큰 것이 파비콘의 캐릭터다. 위에서부터 차례로 스윽 나타난다 */}
            <div className="lhero-chs" aria-hidden="true">
              <Character name="search" className="c1" />
              <Character name="group" className="c2" />
              <Character name="logo" className="c3" />
            </div>
            <div className="lhero-body">
              {/* 넓은 화면에서는 문장마다 한 줄(두 줄), 좁은 화면에서는 이어서 흐른다 */}
              <p className="llead">
                <span>인터뷰를 한곳에 모아 가설 확인부터 인사이트, 페르소나, 아이디어, 컨셉까지 이어서 정리해요.</span> <span>모든 결과에는 원문 근거가 붙고, 직접 확인하고 고칠 수 있어요.</span>
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/projects" className="btn lbtn">
                  시작하기
                </Link>
                <a href="#how" className="btn sec lbtn">
                  어떻게 작동하나요?
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 2. 이런 분께 필요해요 */}
        <section className="lsec" aria-labelledby="who-h">
          <div className="lwrap lsplit">
            <h2 id="who-h" className="lh2">
              이런 분께
              <br />
              필요해요
            </h2>
            <ul className="lwho">
              {WHO.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. 어떻게 작동하나요 */}
        <section id="how" className="lsec lband" aria-labelledby="how-h">
          <div className="lwrap flex flex-col gap-12">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="how-h" className="lh2">
                어떻게
                <br />
                작동하나요
              </h2>
              <Character name="group" className="lsec-ch" />
            </div>
            <ol className="lsteps">
              <li>
                <span className="lnum">1</span>
                <h3>올리기</h3>
                <p>인터뷰 전사본(txt)을 올려요. 진행자와 참가자 발언을 알아서 나누고 번호를 붙여요.</p>
                <Mock label="발언마다 번호와 진행자·참가자 표시가 붙은 전사본을 단순화한 그림" style={{ marginTop: "auto" }}>
                  {[
                    ["A-01", "진행자", "70%"],
                    ["A-02", "참가자", "92%"],
                    ["A-03", "진행자", "48%"],
                    ["A-04", "참가자", "84%"],
                  ].map(([id, role, w]) => (
                    <div key={id} className="lrowm">
                      <b className="small flex-none tabular-nums" style={{ width: 40 }}>
                        {id}
                      </b>
                      <span className={`pill ${role === "참가자" ? "p-done" : "p-wait"}`}>{role}</span>
                      <span className="flex min-w-0 flex-1">
                        <Bar w={w} />
                      </span>
                    </div>
                  ))}
                </Mock>
              </li>
              <li>
                <span className="lnum">2</span>
                <h3>정리 시작</h3>
                <p>버튼 한 번이면 묶기 → 가설 확인 → 페르소나 → 아이디어·컨셉 → 결론까지 차례로 만들어요. 2분쯤 걸리고, 다른 메뉴를 봐도 계속돼요.</p>
                <Mock label="정리 시작 버튼과 차례로 진행되는 다섯 단계를 단순화한 그림" style={{ marginTop: "auto" }}>
                  <span className="btn self-start" style={{ pointerEvents: "none" }}>
                    정리 시작
                  </span>
                  <div className="flex flex-wrap gap-x-3 gap-y-2">
                    {["묶기", "가설 확인", "페르소나", "아이디어·컨셉", "결론"].map((step, i) => (
                      <span key={step} className="s13" style={{ fontWeight: i === 2 ? 700 : 500, opacity: i > 2 ? 0.5 : 1 }}>
                        {i < 2 ? "✓ " : ""}
                        {step}
                        {i === 2 && <span className="spin ml-1" style={{ width: 10, height: 10, verticalAlign: -1 }} />}
                      </span>
                    ))}
                  </div>
                </Mock>
              </li>
              <li>
                <span className="lnum">3</span>
                <h3>확인하고 고치기</h3>
                <p>결과마다 근거 발언을 보며 확인하고, 마음에 들지 않으면 직접 고치거나 다시 만들어요.</p>
                <Mock label="결과 옆에 붙은 원문 인용과 수정, 다시 만들기를 단순화한 그림" style={{ marginTop: "auto" }}>
                  <div className="flex items-center justify-between gap-2">
                    <Bar w="45%" tone="strong" />
                    <span className="flex flex-none gap-3">
                      <span className="link">다시 만들기</span>
                      <span className="link">수정</span>
                    </span>
                  </div>
                  <div className="quote">
                    <div className="q">
                      <Bar w="95%" />
                      <Bar w="70%" />
                      <span className="small muted">참가자 A · A-04 · 원문 보기 →</span>
                    </div>
                  </div>
                </Mock>
              </li>
            </ol>
          </div>
        </section>

        {/* 4. 무엇을 만들어 주나요 */}
        <section id="what" className="lsec" aria-labelledby="what-h">
          <div className="lwrap lsplit">
            <div className="lindex">
              <h2 id="what-h" className="lh2">
                무엇을
                <br />
                만들어 주나요
              </h2>
              <ul aria-label="만들어 주는 것 다섯 가지">
                {FEATURES.map((f) => (
                  <li key={f.id}>
                    <a href={`#${f.id}`}>{f.title}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex min-w-0 flex-col gap-20">
              {FEATURES.map((f) => (
                <article key={f.id} id={f.id} className="lfeat">
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                  {f.mock}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5. 믿을 수 있게 만든 장치 */}
        <section id="trust" className="lsec lband" aria-labelledby="trust-h">
          <div className="lwrap flex flex-col gap-12">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="trust-h" className="lh2">
                믿을 수 있게
                <br />
                만든 장치
              </h2>
              <Character name="search" className="lsec-ch" />
            </div>
            <ul className="ltrust">
              {TRUST.map(([title, desc], i) => (
                <li key={title}>
                  <span className="lnum">{i + 1}</span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. 알아 두세요 */}
        <section className="lsec" aria-labelledby="limits-h">
          <div className="lwrap lsplit">
            <h2 id="limits-h" className="lh2">
              알아 두세요
            </h2>
            <ul className="llimits">
              {LIMITS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* 7. 마지막 버튼 영역 */}
        <section className="lcta" aria-labelledby="cta-h">
          <div className="lwrap lcta-in">
            <div className="flex min-w-0 flex-col items-start gap-5">
              <h2 id="cta-h">인터뷰 정리, 오늘은 2분이면 돼요.</h2>
              <p>샘플 인터뷰 8건으로 먼저 둘러볼 수도 있어요.</p>
              <Link href="/projects" className="btn lbtn lbtn-inv">
                시작하기
              </Link>
            </div>
            <Character name="upload" className="lcta-ch" />
          </div>
        </section>
      </main>

      <footer className="lfoot">
        <div className="lwrap">Opidence · AI 네이티브 커리어캠프 2기 · 전새이_UXUI Designer</div>
      </footer>
    </div>
  );
}
