"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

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
      </div>
    </aside>
  );
}
