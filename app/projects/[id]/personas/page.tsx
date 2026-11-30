import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EvidenceLine, Quotes } from "@/components/Evidence";
import { gate } from "@/components/Gate";
import { EmptyCard, PageHead } from "@/components/Page";
import { MakeOne } from "@/components/MakeOne";
import { ResultBar } from "@/components/ResultBar";
import { InsightListSkeleton } from "@/components/Skeletons";
import { getState } from "@/lib/pipeline";
import { SCENE_SVG } from "@/components/scenes";
import { CUT_LABELS, SCENES, evidenceOf, type Bodies, type Evidence, type Kind } from "@/lib/results";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ method?: string }> };
const METHODS = [
  { key: "goal", kind: "persona_goal", label: "목표 기반 (Cooper)", desc: "목표 기반: 사용자가 이루려는 목표를 중심으로 인물을 그려요." },
  { key: "beh", kind: "persona_behavior", label: "행동 아키타입", desc: "행동 아키타입: 나이나 직업 같은 인구 정보 없이, 행동·니즈·목표·힘든 점으로 유형을 그려요." },
  { key: "jtbd", kind: "persona_jtbd", label: "JTBD(Jobs to be done)", desc: "JTBD(Jobs to be done): 사람 대신 상황과 해내고 싶은 일로 정리해요." },
] as const;

// 방법마다 맨 위에 보여 주는 설명 카드의 내용. parts는 그 방법의 카드를 이루는 조각과 예시 문장, versus는 다른 방법과의 차이다.
const EXPLAIN: Record<(typeof METHODS)[number]["key"], { title: string; intro: string; parts: string[][]; versus: string[][]; note: string }> = {
  goal: {
    title: "목표 기반 페르소나가 뭔가요?",
    intro: "앨런 쿠퍼(Alan Cooper)가 제안한 방법이에요. 이용자가 무엇을 이루려고 하는지, 곧 목표를 중심으로 가상 인물을 그려요. 인물 하나는 이렇게 채워져요.",
    parts: [
      ["목표", "늦지 않게 역에 도착하고 싶다."],
      ["불편", "앱에 나온 자전거 수를 믿기 어렵다."],
      ["행동", "나가기 전에 앱으로 대여소를 확인한다."],
    ],
    versus: [
      ["목표 기반", "“왜 쓰는가”를 봐요. 목표가 같은 사람을 한 인물로 묶어요. 누구를 위해 무엇을 먼저 만들지 정할 때 써요."],
      ["행동 아키타입", "“어떻게 쓰는가”를 봐요. 목표가 같아도 행동이 다르면 다른 유형이 돼요."],
    ],
    note: "세 조각은 예시 문장이에요. 실제 사람이 아니라 인터뷰를 바탕으로 정리한 가상 인물이고, 나이대·직업 같은 인구 정보는 AI가 쓰지 않아요. 올린 인터뷰의 인터뷰이 정보만 그대로 보여 줘요.",
  },
  beh: {
    title: "행동 아키타입이 뭔가요?",
    intro: "나이나 직업 같은 인구 정보 없이, 비슷하게 행동하는 사람들을 한 유형으로 묶는 방법이에요. 유형 하나는 행동·니즈·목표·힘든 점으로 채워져요.",
    parts: [
      ["행동", "나가기 전에 앱에서 자전거 수를 확인한다."],
      ["니즈", "믿을 수 있는 숫자가 필요하다."],
      ["힘든 점", "앱과 현장의 숫자가 달라 헛걸음한다."],
    ],
    versus: [
      ["행동 아키타입", "“어떻게 쓰는가”를 봐요. 행동이 비슷한 사람을 한 유형으로 묶어요. 화면과 흐름을 어떤 행동에 맞출지 정할 때 써요."],
      ["목표 기반", "“왜 쓰는가”를 봐요. 행동이 달라도 목표가 같으면 한 인물이 돼요."],
    ],
    note: "세 조각은 예시 문장이에요. 실제 사람이 아니라 인터뷰를 바탕으로 정리한 가상 인물이고, 나이대·직업 같은 인구 정보는 AI가 쓰지 않아요. 올린 인터뷰의 인터뷰이 정보만 그대로 보여 줘요.",
  },
  jtbd: {
    title: "JTBD가 뭔가요?",
    intro: "Jobs to be done, 우리말로 “해내고 싶은 일”이에요. 어떤 사람인지가 아니라 어떤 상황에서 무엇을 해내려고 하는지로 이용자를 정리하는 방법이에요. 한 문장으로는 이렇게 써요.",
    parts: [
      ["상황", "출근 시간에 쫓길 때,"],
      ["하고 싶은 일", "나는 대여소에 자전거가 실제로 있는지 미리 알고 싶다."],
      ["바라는 결과", "그래서 지각 걱정 없이 역까지 갈 수 있다."],
    ],
    versus: [
      ["페르소나", "“출퇴근 정시형 이용자”처럼 사람의 유형을 그려요. 누구를 위해 만드는지 볼 때 써요."],
      ["JTBD", "“출근 시간에 쫓길 때”처럼 상황과 할 일을 그려요. 같은 사람도 상황이 바뀌면 할 일이 달라져요. 어떤 기능이 필요한지 볼 때 써요."],
    ],
    note: "세 조각은 예시 문장이에요. 한 문장만으로는 장면이 잘 떠오르지 않아서, 아래처럼 4컷으로 풀어 보여 줘요.",
  },
};

// 페르소나: 같은 인터뷰를 세 가지 방법으로 정리한다. 목표 기반은 [정리 시작]이 만들고, 나머지 둘은 이 화면에서 따로 만든다.
export default function Personas({ params, searchParams }: Props) {
  return (
    <>
      <PageHead title="페르소나" sub="같은 인터뷰를 세 가지 방법으로 정리해요. 방법을 바꿔 비교해 보세요." />
      <Suspense fallback={<InsightListSkeleton />}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// 근거 줄 + 근거 참가자의 인터뷰이 정보. 인구 정보(나이대·직업)는 AI가 만들지 않고 사람이 올린 인터뷰의 머리말에서만 가져온다.
// 원문 대조를 통과한 근거 발언이 하나도 없으면 "추측"으로 표시한다(AI 퍼소나가 근거 없는 추측을 되풀이하는 것을 막는 장치).
function Who({ evidence, metas }: { evidence: Evidence; metas: Map<string, string> }) {
  if (evidence.verified.length === 0)
    return (
      <div className="flex flex-col gap-1">
        <span className="pill p-warn self-start">추측</span>
        <span className="small" style={{ color: "var(--warn)" }}>
          이 인물을 받치는 근거 발언을 원문에서 찾지 못했어요. 그대로 믿지 말고 인터뷰에서 확인해 주세요.
        </span>
      </div>
    );
  return (
    <div className="flex flex-col gap-1">
      <EvidenceLine evidence={evidence} />
      <details className="group">
        <summary className="link cursor-pointer list-none">
          <span className="group-open:hidden">근거 참가자의 인터뷰이 정보 보기 ▾</span>
          <span className="hidden group-open:inline">접기 ▴</span>
        </summary>
        <div className="mt-1 flex flex-col gap-1">
          {evidence.participants.map((label) => (
            <span key={label} className="small muted break-words">
              참가자 {label} · {metas.get(label) || "인터뷰이 정보 없음"}
            </span>
          ))}
          <span className="small muted">올린 인터뷰에 사람이 적은 정보예요. AI가 지어낸 것이 아니에요.</span>
        </div>
      </details>
    </div>
  );
}

const List = ({ title, items }: { title: string; items?: string[] }) =>
  !!items && items.length > 0 && (
    <>
      <b className="s13 muted">{title}</b>
      {items.map((s, i) => (
        <span key={i} className="break-words">
          •  {s}
        </span>
      ))}
    </>
  );

async function Body({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  const state = await getState(id);
  const blocked = gate(state, id, "persona_goal", "페르소나는");
  if (blocked) return blocked;
  const { method: wanted } = await searchParams;
  const method = METHODS.find((m) => m.key === wanted) ?? METHODS[0];
  const explain = EXPLAIN[method.key];
  const kind: Kind = method.kind;
  const stored = state.results[kind];
  const base = `/projects/${id}/personas`;
  const metas = new Map(state.transcripts.map((t) => [t.label, t.meta]));
  const cols = (n: number) => `grid gap-6 ${n > 2 ? "min-[961px]:grid-cols-3" : "min-[961px]:grid-cols-2"}`;

  return (
    <>
      <div className="tabs">
        {METHODS.map((m) => (
          <Link key={m.key} href={m.key === "goal" ? base : `${base}?method=${m.key}`} className="chip" aria-current={m.key === method.key ? "page" : undefined}>
            {m.label}
          </Link>
        ))}
      </div>
      {/* 이 방법이 무엇인지: 한 줄 설명, 카드를 이루는 세 조각(예시 문장), 다른 방법과의 차이. 세 방법이 같은 모양이다. */}
      <section className="card">
        <h2 className="m-0 font-bold" style={{ fontSize: 18 }}>
          {explain.title}
        </h2>
        <p className="m-0">{explain.intro}</p>
        <div className="grid gap-3 min-[561px]:grid-cols-3">
          {explain.parts.map(([label, example]) => (
            <div key={label} className="flex min-w-0 flex-col gap-1 rounded-lg bg-fill" style={{ padding: "14px 16px" }}>
              <b className="s13 text-accent">{label}</b>
              <span className="break-words">{example}</span>
            </div>
          ))}
        </div>
        <div className="grid gap-3 min-[561px]:grid-cols-2">
          {explain.versus.map(([name, text]) => (
            <div key={name} className="min-w-0 rounded-lg border border-line" style={{ padding: "14px 16px" }}>
              <b className="block">{name}</b>
              <span className="muted">{text}</span>
            </div>
          ))}
        </div>
        <span className="small muted">{explain.note}</span>
      </section>

      {!stored ? (
        <EmptyCard ill="logo" title={`아직 ${method.label}으로 정리하지 않았어요`} desc="이 방법은 [정리 시작]에 들어 있지 않아요. 필요할 때 여기서 만들어요. 보통 15~30초 걸려요." extra={<MakeOne project={id} kind={kind} />} />
      ) : (
        <ResultBar project={id} kind={kind} body={stored.body} edited={stored.edited} hasPrevious={stored.hasPrevious} {...state.status(kind)} labels={kind === "persona_jtbd" ? { title: "상황", summary: "한 문장", cuts: "스토리보드 4컷", text: "컷 내용" } : undefined}>
          {kind === "persona_goal" && (
            <div className={cols((stored.body as Bodies["persona_goal"]).items.length)}>
              {(stored.body as Bodies["persona_goal"]).items.map((p, i) => {
                const evidence = evidenceOf(p.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    <div className="card-h">
                      <h2 style={{ fontSize: 18 }} className="break-words">
                        {p.name}
                      </h2>
                    </div>
                    <Who evidence={evidence} metas={metas} />
                    {p.summary && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{p.summary}</p>}
                    <div className="flex flex-col gap-2">
                      <List title="목표" items={p.goals} />
                      <List title="불편" items={p.pains} />
                      <List title="행동" items={p.behaviors} />
                    </div>
                    {evidence.verified.length > 0 && <b className="s13 muted">대표 인용</b>}
                    <Quotes project={id} evidence={evidence} max={1} />
                  </section>
                );
              })}
            </div>
          )}
          {kind === "persona_behavior" && (
            <div className={cols((stored.body as Bodies["persona_behavior"]).items.length)}>
              {(stored.body as Bodies["persona_behavior"]).items.map((p, i) => {
                const evidence = evidenceOf(p.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    <div className="card-h">
                      <h2 style={{ fontSize: 18 }} className="break-words">
                        {p.name}
                      </h2>
                    </div>
                    <Who evidence={evidence} metas={metas} />
                    {p.summary && <p className="m-0 break-words" style={{ fontWeight: 500 }}>{p.summary}</p>}
                    <div className="flex flex-col gap-2">
                      <List title="니즈" items={p.needs} />
                      <List title="목표" items={p.goals} />
                      <List title="힘든 점" items={p.pains} />
                      {/* 예전 "행동 변수" 결과에만 있는 정도 눈금 */}
                      {(p.scales ?? []).map((s, k) => (
                        <div key={k} className="row">
                          <span className="blab break-words">{s.label}</span>
                          <span className="persona-scale" role="img" aria-label={`${s.label} 5단계 중 ${s.level}`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <i key={n} className={n <= s.level ? "on" : ""} />
                            ))}
                          </span>
                        </div>
                      ))}
                      <List title="행동" items={p.behaviors} />
                    </div>
                    {evidence.verified.length > 0 && <b className="s13 muted">대표 인용</b>}
                    <Quotes project={id} evidence={evidence} max={1} />
                  </section>
                );
              })}
            </div>
          )}
          {kind === "persona_jtbd" && (
            <div className={(stored.body as Bodies["persona_jtbd"]).items.some((j) => j.cuts) ? "flex flex-col gap-6" : cols((stored.body as Bodies["persona_jtbd"]).items.length)}>
              {(stored.body as Bodies["persona_jtbd"]).items.map((j, i) => {
                const evidence = evidenceOf(j.ids, state.utterances);
                return (
                  <section key={i} className="card">
                    {/* 시안과 같은 머리줄: 순번, 상황, 오른쪽에 근거 줄 */}
                    <div className="row flex-wrap" style={{ gap: 10 }}>
                      <span className="rank" style={{ fontSize: 20 }} aria-hidden="true">
                        {i + 1}
                      </span>
                      <h2 className="m-0 break-words font-bold" style={{ fontSize: 18, flex: "1 1 240px", minWidth: 0 }}>
                        {j.title}
                      </h2>
                      <EvidenceLine evidence={evidence} />
                    </div>
                    <p className="m-0 break-words" style={{ fontSize: 16, fontWeight: 500 }}>
                      {j.summary}
                    </p>
                    {/* 스토리보드 4컷: 상황 → 하고 싶은 일 → 지금 걸리는 것 → 바라는 결과. 그림은 AI가 고른 장면 이름으로 정해 둔 그림을 꺼낸다. */}
                    {j.cuts && (
                      <ol className="cuts">
                        {j.cuts.map((cut, k) => {
                          const cited = evidenceOf(cut.ids, state.utterances).verified;
                          const people = [...new Set(cited.map((c) => c.utterance.label))];
                          return (
                            <li key={k} className="cut">
                              <span className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SCENE_SVG[SCENES.includes(cut.scene) ? cut.scene : "phone"] }} />
                              <span className="cap">
                                <b className="cut-step">
                                  <i>{k + 1}</i>
                                  {CUT_LABELS[k]}
                                </b>
                                <span className="break-words" style={{ fontWeight: 500 }}>
                                  {cut.text}
                                </span>
                                {cited.length === 0 ? (
                                  <span className="cite none">근거 없음 · 원문에서 찾지 못했어요</span>
                                ) : (
                                  <span className="cite">
                                    {people.map((label, n) => (
                                      <span key={label}>
                                        {n > 0 && " / "}참가자 {label} ·{" "}
                                        {cited
                                          .filter((c) => c.utterance.label === label)
                                          .map((c, m) => (
                                            <span key={c.id}>
                                              {m > 0 && ", "}
                                              <Link className="tap-y" href={`/projects/${id}/interviews/${label}?u=${c.id}#${c.id}`} aria-label={`참가자 ${label}의 발언 ${c.id} 원문 보기`}>
                                                {c.id}
                                              </Link>
                                            </span>
                                          ))}
                                      </span>
                                    ))}
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                    {evidence.verified.length > 0 && (
                      <details className="group flex flex-col">
                        <summary className="link cursor-pointer list-none self-start">
                          <span className="group-open:hidden">대표 인용 보기 ▾</span>
                          <span className="hidden group-open:inline">접기 ▴</span>
                        </summary>
                        <div className="mt-3 flex flex-col gap-3">
                          <Quotes project={id} evidence={evidence} max={1} />
                        </div>
                      </details>
                    )}
                  </section>
                );
              })}
            </div>
          )}
          <Link href={`/projects/${id}/features`} className="link self-start">
            아이디어·컨셉으로 가기 →
          </Link>
        </ResultBar>
      )}
    </>
  );
}
