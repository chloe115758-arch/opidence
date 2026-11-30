"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Suspense, useTransition, type ReactNode } from "react";
import { startOver } from "@/app/actions";
import { ILL } from "./illust";
import { JobChip } from "./Jobs";

// 메뉴 8개(design-handoff.md). 주소는 /projects/[id] 아래다. 빈 문자열은 프로젝트 홈.
const items = [
  { path: "", label: "홈" },
  { path: "/interviews", label: "인터뷰" },
  { path: "/insights", label: "인사이트" },
  { path: "/personas", label: "페르소나" },
  { path: "/features", label: "아이디어·컨셉" },
  { path: "/conclusion", label: "결론" },
  { path: "/ask", label: "검색 · 찾기" },
  { path: "/report", label: "리포트" },
];

// 지금 주소가 속한 메뉴. 원문 보기(/interviews/A)는 인터뷰, 목적·가설 고치기(/edit)는 홈에 속한다.
export const activePath = (rest: string) => items.find(({ path }) => path !== "" && rest.startsWith(path))?.path ?? "";

function NavLinks() {
  const { id } = useParams<{ id: string }>();
  const base = `/projects/${id}`;
  const active = activePath(usePathname().slice(base.length));
  return items.map(({ path, label }) => (
    <Link key={path} href={base + path} className="nav" aria-current={path === active ? "page" : undefined}>
      <i aria-hidden="true" />
      {label}
    </Link>
  ));
}

// 개발용. 실제 사용자가 누르면 올려 둔 것을 잃으므로 배포 빌드에는 넣지 않는다(서버 액션도 배포에서는 거부한다).
// 익명 로그인이라 로그아웃은 "새로 시작"과 같다: 올려 둔 것을 이 브라우저에서 다시 볼 수 없으므로 먼저 확인받는다.
function StartOver() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const onClick = () => {
    if (!window.confirm("새로 시작하면 지금 만든 프로젝트와 올린 인터뷰를 이 브라우저에서 다시 볼 수 없어요. 되돌릴 수 없어요. 새로 시작할까요?")) return;
    start(async () => {
      const ok = await startOver().catch(() => false);
      if (ok) router.push("/projects"); // 지금 프로젝트는 더 볼 수 없으므로 목록으로 간다
      else window.alert("새로 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    });
  };
  return (
    <button type="button" className="nav" disabled={pending} onClick={onClick}>
      <i aria-hidden="true" />
      {pending ? "새로 시작하는 중…" : "새로 시작하기"}
      <span className="rounded-md border border-dashed border-line px-1.5 text-xs">개발용</span>
    </button>
  );
}

// name: 프로젝트 이름(서버에서 읽어 넘긴다).
export function Sidebar({ name }: { name: ReactNode }) {
  return (
    <aside className="side">
      <div className="brand">
        <b>
          <i aria-hidden="true" dangerouslySetInnerHTML={{ __html: ILL.logo }} />
          Opidence
        </b>
        {name}
      </div>
      {/* 정리 중이면 "정리 중 · 3/5 페르소나"를 보여 준다. 좁은 화면의 위쪽 메뉴에서도 보인다 */}
      <JobChip />
      <nav aria-label="주 메뉴" style={{ display: "contents" }}>
        {/* 주소를 읽는 부분만 Suspense 안에 둔다(주소가 정해지지 않은 화면의 미리 그리기를 막지 않게) */}
        <Suspense fallback={items.map(({ path, label }) => <span key={path} className="nav"><i aria-hidden="true" />{label}</span>)}>
          <NavLinks />
        </Suspense>
      </nav>
      <div className="side-foot">
        <Link href="/projects" className="nav">
          <i aria-hidden="true" />
          프로젝트 목록
        </Link>
        {/* 개발 모드에서만 보인다. 배포 빌드에서는 이 줄이 통째로 빠진다 */}
        {process.env.NODE_ENV !== "production" && <StartOver />}
      </div>
    </aside>
  );
}
