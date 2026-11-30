import { Sidebar } from "@/components/Sidebar";

// 프로젝트 화면의 틀: 왼쪽 사이드바 240px + 본문(최대 1160px). 960px 이하에서는 사이드바가 위쪽 가로 메뉴가 된다(globals.css).
export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <Sidebar />
      <main>
        <div className="wrap">{children}</div>
      </main>
    </div>
  );
}
