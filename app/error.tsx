"use client";

import { EmptyCard } from "@/components/Page";

// 맨 위 layout 바로 아래에서 그려지므로 화면 틀(여백)을 직접 감싼다.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="app bare">
      <main>
        <div className="wrap">
          <EmptyCard ill="logo" title="화면을 불러오지 못했어요" desc="잠시 뒤 다시 시도해 주세요. 올려 둔 인터뷰는 그대로 있어요.">
            <button type="button" className="btn" onClick={() => retry()}>
              다시 시도
            </button>
          </EmptyCard>
        </div>
      </main>
    </div>
  );
}
