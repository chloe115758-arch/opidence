"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useTransition } from "react";
import { startOver } from "@/app/actions";

// 메뉴 8개(design-handoff.md). 주소는 프로젝트 안으로 옮길 때 함께 바꾼다.
const items = [
  { href: "/home", label: "홈" },
  { href: "/", label: "인터뷰" },
  { href: "/insights", label: "인사이트" },
  { href: "/personas", label: "페르소나" },
  { href: "/features", label: "기능 도출" },
  { href: "/conclusion", label: "결론" },
  { href: "/ask", label: "검색 · 찾기" },
  { href: "/report", label: "리포트" },
];

// 원문 보기(/transcripts/…)는 인터뷰 메뉴에 속한다.
const activeHref = (pathname: string) =>
  pathname.startsWith("/transcripts") ? "/" : (items.find(({ href }) => href !== "/" && pathname.startsWith(href))?.href ?? "/");

function NavLinks() {
  const active = activeHref(usePathname());
  return items.map(({ href, label }) => (
    <Link key={href} href={href} className="nav" aria-current={href === active ? "page" : undefined}>
      <i aria-hidden="true" />
      {label}
    </Link>
  ));
}

// 개발용. 실제 사용자가 누르면 올려 둔 것을 잃으므로 배포 빌드에는 넣지 않는다(서버 액션도 배포에서는 거부한다).
// 익명 로그인이라 로그아웃은 "새로 시작"과 같다: 올려 둔 것을 이 브라우저에서 다시 볼 수 없으므로 먼저 확인받는다.
function StartOver() {
  const [pending, start] = useTransition();
  const onClick = () => {
    if (!window.confirm("새로 시작하면 지금 올린 인터뷰와 인사이트를 이 브라우저에서 다시 볼 수 없어요. 되돌릴 수 없어요. 새로 시작할까요?")) return;
    start(async () => {
      const ok = await startOver().catch(() => false);
      if (!ok) window.alert("새로 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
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

// 프로젝트 이름 줄은 화면이 프로젝트에 속하게 되면 채운다(지금은 비워 둔다).
export function Sidebar() {
  return (
    <aside className="side">
      <div className="brand">
        <b>Opidence</b>
      </div>
      <nav aria-label="주 메뉴" style={{ display: "contents" }}>
        {/* 주소를 읽는 부분만 Suspense 안에 둔다(주소가 정해지지 않은 화면의 미리 그리기를 막지 않게) */}
        <Suspense fallback={items.map(({ href, label }) => <Link key={href} href={href} className="nav"><i aria-hidden="true" />{label}</Link>)}>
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
