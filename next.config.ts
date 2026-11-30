import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // 서버가 실행 중에 읽는 파일(샘플 인터뷰, 프롬프트)을 배포 묶음에 넣는다
  outputFileTracingIncludes: { "/projects/**": ["./data/interviews/interview_*.txt", "./prompts/*.md"] },
  partialPrefetching: true,
  // 화면을 프로젝트 안으로 옮기기 전의 주소는 프로젝트 목록으로 보낸다(임시 이동: 나중에 이 주소를 다시 쓸 수 있다). 첫 화면("/")은 서비스 소개다(app/page.tsx)
  redirects: async () =>
    ["/insights", "/ask", "/home", "/report", "/personas", "/features", "/conclusion", "/transcripts/:path*"].map((source) => ({ source, destination: "/projects", permanent: false })),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
