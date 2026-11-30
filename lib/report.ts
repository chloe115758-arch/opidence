// 리포트 내보내기: 저장된 묶음·요약·근거만 모아 Markdown 글로 만든다. AI를 새로 부르지 않고, DB를 바꾸지 않는다.
// 브라우저에서 내보내기를 누를 때 부른다(그래서 "만든 날"이 누른 날이다). 인용은 DB의 원문이고, 묶음 제목과 요약만 AI가 쓴 글이다.
import type { Checked } from "./evidence";

export type ReportInsight = { title: string; summary: string; evidence: Checked[] };

const QUOTES = 3; // 묶음마다 보여 줄 인용 수(최대)

// 한국은 서머타임이 없어 +9시간 고정(lib/store.ts와 같은 방식). 예: "2026. 11. 26"
const day = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, ". ");

// AI가 쓴 글과 원문에 든 Markdown 기호가 리포트 모양을 깨지 않게 막는다. 줄바꿈은 한 칸으로 합친다(저장된 발언에는 원래 줄바꿈이 없다).
const esc = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/([\\`*_{}[\]<>#|~])/g, "\\$1")
    .replace(/^(\d+)\./, "$1\\.")
    .replace(/^([-+!])/, "\\$1");

type Cited = Extract<Checked, { status: "verified" }>;

// 대표 인용: 서로 다른 참가자의 발언을 먼저(근거 순서대로 참가자마다 첫 발언), 모자라면 남은 근거를 순서대로 채운다. 보여 줄 때는 근거 순서로 돌려놓는다.
// 코드는 뜻을 가릴 수 없어서 "대표"는 이 규칙으로 고른 것일 뿐이다.
function pickQuotes(cited: Cited[]): Cited[] {
  const chosen = new Set<Cited>();
  const seen = new Set<string>();
  for (const c of cited) {
    if (chosen.size >= QUOTES) break;
    if (!seen.has(c.utterance.label)) {
      seen.add(c.utterance.label);
      chosen.add(c);
    }
  }
  for (const c of cited) if (chosen.size < QUOTES) chosen.add(c);
  return cited.filter((c) => chosen.has(c));
}

// v2에서 더 담는 것(있는 것만). 글은 화면에서 사람이 고친 내용 그대로이고, 인용은 원문이다.
export type ReportExtra = {
  purpose?: string;
  conclusion?: { problem: string; insights: string[]; proposals: string[]; limits: string[]; strength?: string }; // strength: 지켜야 할 강점 한 줄
  hypotheses?: { text: string; verdict: string; summary: string; support: number; counter: number }[]; // support·counter는 근거로 인정된 참가자 수
  personas?: { name: string; summary: string; goals: string[]; pains: string[]; behaviors: string[]; quote?: Cited }[];
  concepts?: { size: string; name: string; summary: string; features: string[]; participants: number }[]; // 크기가 다른 컨셉 3개. participants: 바탕 테마를 말한 참가자 수
  mvp?: { title: string; reason: string; participants: number }[];
  nice?: { title: string; reason: string; participants: number }[];
};
const bullets = (title: string, list: string[]) => (list.length ? [`**${title}**`, list.map((x) => `- ${esc(x)}`).join("\n")] : []);

// 묶음이 하나도 없으면 빈 문자열을 돌려준다(화면은 이때 내보내기를 보여 주지 않는다).
export function buildReport({
  insights,
  transcriptCount,
  analyzedAt,
  now,
  extra,
}: {
  insights: ReportInsight[];
  transcriptCount: number;
  analyzedAt: string | null; // 가장 최근에 성공한 분석의 시각(ISO). 모르면 null
  now: Date;
  extra?: ReportExtra;
}): string {
  if (insights.length === 0) return "";
  const withQuotes: { insight: ReportInsight; cited: Cited[] }[] = [];
  const without: ReportInsight[] = [];
  for (const insight of insights) {
    const seen = new Set<string>(); // 같은 발언이 두 번 연결돼 있어도 한 번만 센다
    const cited = insight.evidence.filter((e): e is Cited => e.status === "verified" && !seen.has(e.utterance.id) && !!seen.add(e.utterance.id));
    if (cited.length > 0) withQuotes.push({ insight, cited });
    else without.push(insight);
  }

  const head = [`만든 날 ${day(now)}`, `지금 올라 있는 전사본 ${transcriptCount}건`, ...(analyzedAt ? [`분석한 날 ${day(new Date(analyzedAt))}`] : [])];
  const out: string[] = ["# Opidence 리포트", head.join(" · ")];

  // 결론과 가설 판정을 먼저 싣는다(읽는 사람이 답부터 본다). 그 뒤에 근거가 되는 묶음이 이어진다.
  if (extra?.purpose) out.push(`리서치 목적: ${esc(extra.purpose)}`);
  if (extra?.conclusion) {
    const c = extra.conclusion;
    out.push("# 결론", "**문제 정의**", esc(c.problem), ...bullets("핵심 인사이트", c.insights), ...bullets("제안", c.proposals), ...(c.strength ? ["**지켜야 할 강점**", esc(c.strength)] : []), ...bullets("한계", c.limits));
  }
  if (extra?.hypotheses?.length) {
    out.push("# 가설 판정");
    for (const h of extra.hypotheses) out.push(`- **${esc(h.verdict)}** · ${esc(h.text)} (지지 참가자 ${h.support}명, 반대 참가자 ${h.counter}명)${h.summary ? `\n  ${esc(h.summary)}` : ""}`);
  }
  if (extra) out.push("# 가장 많이 나온 답변");

  withQuotes.forEach(({ insight, cited }, i) => {
    const labels = [...new Set(cited.map((c) => c.utterance.label))].sort();
    const picked = pickQuotes(cited);
    // 인용이 근거 전체보다 적으면 알린다: 요약에는 있는데 인용에는 안 보이는 내용이 있을 수 있다
    const more = picked.length < cited.length ? ` · 근거 ${cited.length}개 중 ${picked.length}개를 실었어요` : "";
    out.push(`## ${i + 1}. ${esc(insight.title)}`, esc(insight.summary), `참가자 ${labels.length}명의 발언을 근거로 달았어요 (${labels.join(", ")})${more}`);
    for (const c of picked) out.push(`> “${esc(c.utterance.text)}” — 참가자 ${c.utterance.label} · ${c.utterance.id}`);
  });

  if (without.length > 0) {
    out.push(`## 근거를 찾지 못한 묶음 (${without.length}개)`);
    for (const insight of without) out.push(`### ${esc(insight.title)}`, esc(insight.summary), "원문에서 근거를 찾지 못했어요.");
  }

  if (extra?.personas?.length) {
    out.push("# 페르소나 (목표 기반, 가상 인물)");
    for (const p of extra.personas) {
      out.push(`## ${esc(p.name)}`, esc(p.summary), ...bullets("목표", p.goals), ...bullets("불편", p.pains), ...bullets("행동", p.behaviors));
      if (p.quote) out.push(`> “${esc(p.quote.utterance.text)}” — 참가자 ${p.quote.utterance.label} · ${p.quote.utterance.id}`);
    }
  }
  if (extra?.concepts?.length) {
    out.push("# 컨셉 3개");
    extra.concepts.forEach((c, i) => out.push(`## ${i + 1}. ${esc(c.name)} (${esc(c.size)})`, esc(c.summary), ...bullets("핵심 기능", c.features), `바탕이 된 테마를 말한 참가자 ${c.participants}명${i === 0 ? " · MVP 추천" : ""}`));
  } else if (extra?.mvp?.length) {
    out.push("# MVP 추천 기능");
    extra.mvp.forEach((f, i) => out.push(`${i + 1}\\. **${esc(f.title)}** — ${esc(f.reason)} (근거 참가자 ${f.participants}명)`));
    if (extra.nice?.length) out.push("**하면 좋은 기능**", extra.nice.map((f) => `- ${esc(f.title)} — ${esc(f.reason)} (근거 참가자 ${f.participants}명)`).join("\n"));
  }

  if (extra) out.push("---", "요약과 제안은 AI가 도출하고 작성자가 검토했어요. 인용은 원문 그대로예요.");
  else out.push("---", "인용은 원문 그대로예요. 묶음 제목과 요약은 AI가 만들었어요.", "근거가 묶음의 뜻과 맞는지는 직접 확인해 주세요.");
  return out.join("\n\n") + "\n";
}

// 내려받을 파일 이름. 예: opidence-리포트-2026-11-26.md
export const reportFileName = (now: Date) => `opidence-리포트-${day(now).replace(/\. /g, "-")}.md`;
