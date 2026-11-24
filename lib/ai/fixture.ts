import type { Transcript, Utterance } from "../types";

// MOCK_AI=1일 때 OpenAI 대신 돌려주는 가짜 응답. "근거 없음" 경로(없는 ID, 진행자 ID, 변형 ID, ID 없음)를 일부러 만든다.
// ID는 사용자의 전사본에서 골라서, 어떤 전사본이든 같은 구성으로 나온다.
export function mockClusters(transcripts: Transcript[]) {
  const all = transcripts.flatMap((t) => t.utterances);
  const people = all.filter((u) => u.role === "participant").map((u) => u.id);
  const mod = all.find((u) => u.role === "moderator")?.id;
  const [a, b, c, d] = people;
  const ids = (...list: (string | undefined)[]) => list.filter((x): x is string => !!x);

  return {
    output: {
      clusters: [
        { title: "① 정상: 모두 원문과 일치", summary: "참가자 발언 번호만 담은 묶음", utterance_ids: ids(a, b, c) },
        { title: "② 섞임: 정상 1 · 없는 번호 1 · 진행자 번호 1", summary: "일부만 근거로 인정돼야 한다", utterance_ids: ids(d, "Z-99", mod) },
        { title: "③ 전부 탈락", summary: "근거가 하나도 인정되지 않아야 한다", utterance_ids: ids("Z-98", mod) },
        // 실제 ID를 소문자·앞 공백으로 바꾼 것. 고쳐 주지 않고 not_found여야 한다.
        { title: "④ 변형 번호", summary: "비슷한 번호를 고쳐 주지 않는다", utterance_ids: ids(a?.toLowerCase(), b && ` ${b}`) },
        { title: "⑤ 번호 없음", summary: "AI가 발언 번호를 붙이지 않은 경우", utterance_ids: [] },
        { title: "⑥ 중복 번호", summary: "같은 번호가 두 번 오면 하나로 합친다", utterance_ids: ids(a, a) },
      ],
    },
    inputTokens: null,
    outputTokens: null,
  };
}

// MOCK_AI=1일 때 OpenAI 대신 쓰는 가짜 임베딩. 글이 같으면 벡터가 같고 글이 다르면 벡터가 다르다. 뜻은 담지 않는다(찾은 순서가 의미 없다).
// 차원 1536은 db의 vector(1536)과 같아야 한다.
export function mockEmbedding(text: string): number[] {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return Array.from({ length: 1536 }, () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 2 ** 31 - 1;
  });
}

// MOCK_AI=1일 때 검색 · 찾기가 OpenAI 대신 돌려주는 가짜 응답. 사용성 테스트 재료다(docs/plan.md "의도적 오류 데이터").
// 샘플 8건이 올라와 있으면 아래 세 문장을 그대로 돌려준다. 아니면 사용자의 전사본에서 번호를 골라 같은 구성으로 만든다.
// shortcut: 샘플 여부는 라벨 A~H와 다섯 발언의 화자만 본다. 같은 번호·화자를 가진 다른 전사본이면 잘못 알아본다(개발 전용이라 둔다).
export function mockAnswer(all: Utterance[]) {
  const byId = new Map(all.map((u) => [u.id, u]));
  const labels = new Set(all.map((u) => u.id.split("-")[0]));
  const isSample =
    [..."ABCDEFGH"].every((l) => labels.has(l)) &&
    ["A-08", "H-08", "C-08", "C-10"].every((id) => byId.get(id)?.role === "participant") &&
    byId.get("A-07")?.role === "moderator";

  const sentences = isSample
    ? [
        // C-08은 실제 참가자 발언이지만 뜻이 반대다("반납은 쉬워요… 불만 없어요"). 사람이 읽어야 알 수 있는 오류.
        { text: "반납이 제대로 됐는지 확신하기 어렵다는 말이 여러 번 나왔습니다.", utterance_ids: ["A-08", "H-08", "C-08"] },
        // A-07은 진행자 발언, Z-99는 없는 번호. 코드가 걸러 낸다.
        { text: "반납이 처리되지 않아 추가 요금이 나온 경우도 있었습니다.", utterance_ids: ["C-10", "A-07", "Z-99"] },
        // 근거가 없는 문장. 기본으로 숨겨져야 한다.
        { text: "대부분의 참가자가 앱 사용을 그만두었습니다.", utterance_ids: [] },
      ]
    : (() => {
        const people = all.filter((u) => u.role === "participant").map((u) => u.id);
        const mod = all.find((u) => u.role === "moderator")?.id;
        return [
          { text: "(가짜 응답) 참가자 발언만 근거로 단 문장입니다.", utterance_ids: people.slice(0, 3) },
          { text: "(가짜 응답) 정상 1개, 진행자 번호 1개, 없는 번호 1개를 단 문장입니다.", utterance_ids: [people[3], mod, "Z-99"].filter((x): x is string => !!x) },
          { text: "(가짜 응답) 근거가 없는 문장입니다.", utterance_ids: [] },
        ];
      })();
  return { output: { sentences }, inputTokens: null, outputTokens: null };
}

// MOCK_AI=1일 때 질문 기반 분석(프롬프트 v2)이 OpenAI 대신 돌려주는 가짜 응답. 질문 번호마다 다른 경우를 일부러 만든다:
//   질문 1: 정상(지지 3 · 반대 1 · 섞인 말 1) / 질문 2: 근거가 약함(지지 1 + 없는 번호, 반대 자리에 진행자 번호 → 반대되는 말을 찾지 못함) / 질문 3: 근거 없음(없는 번호뿐)
//   발견: 여러 명이 말한 이야기 1개, 한 명만 말한 이야기 1개, 인정된 근거가 없는 이야기 1개(저장되지 않는다)
// 번호는 사용자의 전사본에서 골라서, 어떤 전사본이든 같은 구성으로 나온다(전사본이 짧으면 같은 발언이 겹칠 수 있다).
export function mockAnswers(transcripts: Transcript[], questions: string[]) {
  const all = transcripts.flatMap((t) => t.utterances);
  const people = all.filter((u) => u.role === "participant");
  const mod = all.find((u) => u.role === "moderator")?.id;
  const id = (i: number) => (people.length ? people[i % people.length].id : undefined);
  const list = (...xs: (string | undefined)[]) => xs.filter((x): x is string => !!x);
  const labels = [...new Set(people.map((u) => u.label))];
  const nth = (label: string | undefined, n: number) => people.filter((u) => u.label === label)[n]?.id;

  const per = [
    { answer: "(가짜 응답) 질문 1: 지지 3개, 반대 1개, 섞인 말 1개를 단 답이에요.", support_ids: list(id(0), id(1), id(2)), counter_ids: list(id(3)), mixed_ids: list(id(4)) },
    { answer: "(가짜 응답) 질문 2: 지지 1개와 없는 번호를 달고, 반대 자리에는 진행자 번호만 둔 답이에요.", support_ids: list(id(5), "Z-99"), counter_ids: list(mod), mixed_ids: [] },
    { answer: "전사본에서 이 질문에 답하는 발언을 찾지 못했다.", support_ids: ["Z-98"], counter_ids: [], mixed_ids: [] },
  ];
  return {
    output: {
      answers: questions.map((_, i) => ({ q: i + 1, ...per[i % per.length] })),
      discoveries: [
        { title: "(가짜 응답) 여러 명이 말한 이야기", summary: "서로 다른 참가자의 발언을 근거로 단 발견이에요.", utterance_ids: list(nth(labels[0], 0), nth(labels[1], 0)) },
        { title: "(가짜 응답) 한 명만 말한 이야기", summary: "한 참가자의 발언만 근거로 단 발견이에요. 접어서 보여 줘야 해요.", utterance_ids: list(nth(labels[2] ?? labels[0], 1)) },
        { title: "(가짜 응답) 근거가 인정되지 않은 이야기", summary: "없는 번호만 달아서 저장되지 않아야 해요.", utterance_ids: ["Z-77"] },
      ],
    },
    inputTokens: null,
    outputTokens: null,
  };
}
