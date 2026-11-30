import type { Metadata } from "next";
import { Providers } from "@/components/Providers";
import { Toaster } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "Opidence",
  description: "인터뷰를 주제별로 묶고, 묶음마다 원문 근거를 붙여 정리해요.",
};

// 화면 틀(사이드바 + 본문)은 app/(project)/layout.tsx, 사이드바 없는 틀은 app/projects/layout.tsx에 있다.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full" suppressHydrationWarning>
      <head>
        {/* 본문 글꼴 Pretendard. 못 불러오면 Noto Sans KR, 시스템 글꼴 순서로 쓴다(globals.css의 --font-sans) */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link
          rel="stylesheet"
          crossOrigin=""
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-jp-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-full">
        <Providers>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
