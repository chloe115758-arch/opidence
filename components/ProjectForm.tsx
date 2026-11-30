"use client";

import { Button, SectionMessage, TextButton, TextField } from "@montage-ui/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { create } from "@/app/projects/actions";
import { MAX_HYPOTHESES, MAX_HYPOTHESIS, MAX_NAME, MAX_PURPOSE, cleanProject } from "@/lib/project";

// 새 프로젝트: 이름(필수), 리서치 목적(선택), 가설(선택, 3개까지). 규칙은 lib/project.ts 하나를 화면과 서버가 함께 쓴다.
export function ProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [hypotheses, setHypotheses] = useState<string[]>([""]);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = { name, purpose, hypotheses };
    const cleaned = cleanProject(input);
    if (!cleaned.ok) return setProblem(cleaned.message);
    setProblem(null);
    start(async () => {
      try {
        const failed = await create(input);
        if (failed) setProblem(failed);
        else router.push("/projects");
      } catch {
        setProblem("연결이 끊겨서 만들지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border border-line bg-surface p-6">
      <div className="space-y-2">
        <label htmlFor="project-name" className="block text-sm font-semibold text-fg">
          프로젝트 이름
        </label>
        <TextField id="project-name" value={name} disabled={pending} maxLength={MAX_NAME} placeholder="예: 따릉이 앱 이용 경험 인터뷰" onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="space-y-2">
        <label htmlFor="project-purpose" className="block text-sm font-semibold text-fg">
          리서치 목적 (선택)
        </label>
        <TextField
          id="project-purpose"
          value={purpose}
          disabled={pending}
          maxLength={MAX_PURPOSE}
          placeholder="예: 대여·반납 과정의 불편을 찾아 개선 방향을 정한다"
          onChange={(e) => setPurpose(e.target.value)}
        />
        <p className="text-sm text-fg-2">이 리서치로 무엇을 알고 싶은지 한 줄로 써 주세요.</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-fg">가설 (선택, {MAX_HYPOTHESES}개까지)</legend>
        <p className="text-sm text-fg-2">인터뷰 전에 예상한 것을 적어 두세요. 나중에 고칠 수 있어요.</p>
        <div className="space-y-2">
          {hypotheses.map((h, i) => (
            <div key={i}>
              <label htmlFor={`hypothesis-${i}`} className="sr-only">
                가설 {i + 1}
              </label>
              <TextField
                id={`hypothesis-${i}`}
                value={h}
                disabled={pending}
                maxLength={MAX_HYPOTHESIS}
                placeholder={i === 0 ? "예: 이용자는 반납이 끝났는지 바로 확인하지 못해 불안해할 것이다" : undefined}
                onChange={(e) => setHypotheses((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </div>
          ))}
        </div>
        {hypotheses.length < MAX_HYPOTHESES && (
          <TextButton className="tap" size="small" disabled={pending} onClick={() => setHypotheses((list) => [...list, ""])}>
            + 가설 추가
          </TextButton>
        )}
      </fieldset>

      <div aria-live="polite">{problem && <SectionMessage variant="negative">{problem}</SectionMessage>}</div>

      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        <Link href="/projects" className="tap text-sm font-medium text-fg-2 hover:text-fg">
          취소
        </Link>
        <Button type="submit" size="medium" loading={pending}>
          프로젝트 만들기
        </Button>
      </div>
    </form>
  );
}
