"use client";

import { useState } from "react";
import { buildReport, reportFileName, type ReportExtra, type ReportInsight } from "@/lib/report";
import { PageHead } from "./Page";
import { Banner, Button, toast } from "./ui";

// 리포트: 저장된 묶음·요약·근거를 Markdown 글로 정리해 보여 주고, 복사하거나 파일로 받는다(프로토타입의 리포트 화면).
// 글은 브라우저에서 만든다(서버로 보내는 것도, 새로 AI를 부르는 것도 없다). 만드는 규칙은 lib/report.ts.
export function Report({ insights, transcriptCount, analyzedAt, extra }: { insights: ReportInsight[]; transcriptCount: number; analyzedAt: string | null; extra?: ReportExtra }) {
  const [now] = useState(() => new Date()); // "만든 날"은 화면을 연 날이다
  const text = buildReport({ insights, transcriptCount, analyzedAt, now, extra });

  function download() {
    // BOM은 붙이지 않는다: 일부 Markdown 뷰어가 첫 줄을 깨뜨린다
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = reportFileName(now);
    a.click();
    URL.revokeObjectURL(url);
    toast("파일을 받았어요");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast("복사했어요");
    } catch {
      toast("복사하지 못했어요. 아래 글을 직접 선택해 복사해 주세요"); // 클립보드는 https나 localhost에서만 쓸 수 있다
    }
  }

  return (
    <>
      <PageHead title="리포트" sub="노션이나 슬랙에 붙여 넣을 수 있게 정리했어요.">
        <Button variant="sec" onClick={download}>
          Markdown 파일로 받기
        </Button>
        <Button onClick={copy}>복사</Button>
      </PageHead>
      <Banner info>
        <span className="s13">리포트에는 원문 인용이 그대로 들어가요. 공유하기 전에 이름 같은 개인정보가 없는지 확인해 주세요.</span>
      </Banner>
      {/* 서버와 브라우저의 시각이 달라 "만든 날"이 다를 수 있다(자정 무렵) */}
      <pre className="report" tabIndex={0} aria-label="리포트 내용" suppressHydrationWarning>
        {text}
      </pre>
    </>
  );
}
