"use client";

import Link from "next/link";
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

// 토스트: 어디서든 toast("저장했어요")로 띄운다. 화면을 옮겨도 남도록 <Toaster />는 맨 위 layout에 하나만 둔다. 자리는 화면 오른쪽 위다.
// action을 주면 버튼이나 링크가 붙고 더 오래 남는다. alert면 실패 안내로, 닫기 전까지 남고 화면 읽기 도구가 바로 읽는다.
export type ToastOptions = { action?: { label: string; href?: string; onClick?: () => void }; alert?: boolean };
type ToastState = ToastOptions & { message: string; id: number };
const EVENT = "opidence-toast";
export const toast = (message: string, options: ToastOptions = {}) => window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, ...options } }));

export function Toaster() {
  const [current, setCurrent] = useState<ToastState | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => {
      const detail = (e as CustomEvent<ToastOptions & { message: string }>).detail;
      setCurrent({ ...detail, id: Date.now() });
      setOn(true);
      clearTimeout(timer);
      // 실패 안내는 닫을 때까지, 버튼이 있으면 10초, 그 밖에는 2.5초 뒤에 사라진다
      if (!detail.alert) timer = setTimeout(() => setOn(false), detail.action ? 10_000 : 2500);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      clearTimeout(timer);
    };
  }, []);
  const close = () => setOn(false);
  // 알림 영역은 처음부터 화면에 있어야 화면 읽기 도구가 바뀐 내용을 읽는다. 실패는 role="alert"로 바로 읽힌다.
  return (
    <div className={`toast ${on ? "on" : ""}`} role="status" aria-live="polite" aria-atomic="true">
      {current && on && (
        <>
          <span key={current.id} role={current.alert ? "alert" : undefined} className="min-w-0 break-words">
            {current.message}
          </span>
          {current.action &&
            (current.action.href ? (
              <Link href={current.action.href} className="toast-act" onClick={close}>
                {current.action.label}
              </Link>
            ) : (
              <button
                type="button"
                className="toast-act"
                onClick={() => {
                  close();
                  current.action?.onClick?.();
                }}
              >
                {current.action.label}
              </button>
            ))}
          {(current.alert || current.action) && (
            <button type="button" className="toast-act" aria-label="알림 닫기" style={{ textDecoration: "none" }} onClick={close}>
              ✕
            </button>
          )}
        </>
      )}
    </div>
  );
}
