"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { create, update } from "@/app/projects/actions";
import { Banner, Button, toast } from "./ui";
import { MAX_HYPOTHESES, MAX_HYPOTHESIS, MAX_NAME, MAX_PURPOSE, cleanProject } from "@/lib/project";

// 프로젝트 만들기와 고치기: 이름(필수), 리서치 목적(선택), 가설(선택, 3개까지). 규칙은 lib/project.ts 하나를 화면과 서버가 함께 쓴다.
// project를 주면 고치는 화면이다(그 값으로 칸을 채우고, 저장하면 프로젝트 홈으로 돌아간다).
export function ProjectForm({ project }: { project?: { id: string; name: string; purpose: string; hypotheses: string[] } }) {
  const router = useRouter();
  const [name, setName] = useState(project?.name ?? "");
  const [purpose, setPurpose] = useState(project?.purpose ?? "");
  const [hypotheses, setHypotheses] = useState<string[]>(project?.hypotheses.length ? project.hypotheses : [""]);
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
        const result = project ? await update(project.id, input) : await create(input);
        if ("message" in result) setProblem(result.message);
        else {
          router.push(`/projects/${result.id}`); // 만들면 바로 그 프로젝트의 홈으로 간다
          toast(project ? "저장했어요" : "프로젝트를 만들었어요");
        }
      } catch {
        setProblem(`연결이 끊겨서 ${project ? "저장하지" : "만들지"} 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.`);
      }
    });
  };

  return (
    <form onSubmit={submit} className="card">
      <div className="field">
        <label htmlFor="project-name">프로젝트 이름</label>
        <input id="project-name" value={name} disabled={pending} maxLength={MAX_NAME} placeholder="예: 따릉이 앱 이용 경험 인터뷰" onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="field">
        <label htmlFor="project-purpose">리서치 목적 (선택)</label>
        <input
          id="project-purpose"
          value={purpose}
          disabled={pending}
          maxLength={MAX_PURPOSE}
          placeholder="예: 대여·반납 과정의 불편을 찾아 개선 방향을 정한다"
          onChange={(e) => setPurpose(e.target.value)}
        />
        <div className="hint">이 리서치로 무엇을 알고 싶은지 한 줄로 써 주세요.</div>
      </div>

      <fieldset className="field m-0 min-w-0 border-0 p-0">
        <legend className="muted small mb-1 p-0 font-medium">가설 (선택, {MAX_HYPOTHESES}개까지)</legend>
        <div className="flex flex-col gap-2">
          {hypotheses.map((h, i) => (
            <input
              key={i}
              aria-label={`가설 ${i + 1}`}
              value={h}
              disabled={pending}
              maxLength={MAX_HYPOTHESIS}
              placeholder="예: 이용자는 반납이 끝났는지 바로 확인하지 못해 불안해할 것이다"
              onChange={(e) => setHypotheses((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
        </div>
        <div className="hint">인터뷰 전에 예상한 것을 적어 두세요. 나중에 고칠 수 있어요.</div>
        {hypotheses.length < MAX_HYPOTHESES && (
          <button type="button" className="link tap" disabled={pending} onClick={() => setHypotheses((list) => [...list, ""])}>
            + 가설 추가
          </button>
        )}
      </fieldset>

      <div aria-live="polite" style={{ display: "contents" }}>{problem && <Banner alert>{problem}</Banner>}</div>

      <div className="acts" style={{ justifyContent: "flex-end" }}>
        <Link href={project ? `/projects/${project.id}` : "/projects"} className="btn sec">
          취소
        </Link>
        <Button type="submit" loading={pending}>
          {project ? "저장" : "프로젝트 만들기"}
        </Button>
      </div>
    </form>
  );
}
