// 프로젝트 밖 화면(목록, 만들기)의 틀: 사이드바 없이 본문만 가운데에 둔다.
export default function ProjectsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app bare">
      <main>
        <div className="wrap">{children}</div>
      </main>
    </div>
  );
}
