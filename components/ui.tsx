"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

// 프로토타입과 같은 모양의 공통 컴포넌트. 모양은 globals.css의 클래스(.btn, .pill, .banner, .toast)가 정하고 여기는 동작만 더한다.

// 버튼: 주요(파랑) / sec(흰 바탕 + 테두리) / sm. loading이면 돌아가는 표시를 붙이고 누를 수 없게 한다.
export function Button({
  variant = "primary",
  small,
  loading,
  className = "",
  children,
  ...rest
}: { variant?: "primary" | "sec"; small?: boolean; loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || loading} aria-busy={loading || undefined} className={`btn ${variant === "sec" ? "sec" : ""} ${small ? "sm" : ""} ${className}`}>
      {loading && <span className="spin mr-2" aria-hidden="true" />}
      {children}
    </button>
  );
}

// 상태 알약. done·redo·doing·wait은 진행 현황, agree·disagree는 가설 판정(일치·불일치), ok·warn은 그 밖의 상태.
export type PillKind = "done" | "redo" | "doing" | "wait" | "ok" | "warn" | "agree" | "disagree";
export const Pill = ({ kind, children }: { kind: PillKind; children: ReactNode }) => <span className={`pill p-${kind}`}>{children}</span>;

// 안내 띠: 기본은 경고(주황 바탕), info는 파랑 바탕. 실패를 알릴 때는 alert를 준다.
export function Banner({ info, alert, children }: { info?: boolean; alert?: boolean; children: ReactNode }) {
  return (
    <div role={alert ? "alert" : undefined} className={`banner ${info ? "info" : ""}`}>
      <b aria-hidden="true" style={{ color: info ? "var(--acc)" : "var(--warn)" }}>
        {info ? "✓" : "!"}
      </b>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// 토스트: 어디서든 toast("저장했어요")로 띄운다. 화면을 옮겨도 남도록 <Toaster />는 맨 위 layout에 하나만 둔다.
const EVENT = "opidence-toast";
export const toast = (message: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));

export function Toaster() {
  const [message, setMessage] = useState("");
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => {
      setMessage((e as CustomEvent<string>).detail);
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 2200);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className={`toast ${on ? "on" : ""}`} role="status" aria-live="polite">
      {message}
    </div>
  );
}
