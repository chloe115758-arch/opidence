// 심볼: logo-mark.svg와 같은 그림. 선과 바탕은 토큰(--color-fg, --color-surface)을 따라 어두운 화면에서도 보인다. 파란 점은 --color-accent.
// clipPath id가 화면에 여러 개 있어도 모양이 같아서 어느 것을 가리켜도 같다.
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" className={className}>
      <defs>
        <clipPath id="above-rim">
          <path d="M0 0 H64 V52 H50 A20 7 0 0 1 10 52 H0 Z" />
        </clipPath>
      </defs>
      <ellipse cx="30" cy="52" rx="20" ry="7" fill="#C9CDD2" stroke="var(--color-fg)" strokeWidth="2.5" />
      <path d="M42 34 C48 31 51 25 51 17" fill="none" stroke="var(--color-fg)" strokeWidth="9" strokeLinecap="round" />
      <g clipPath="url(#above-rim)">
        <path
          d="M19 62 C18 46 16 28 27 21 C37 15 46 24 44 34 C43 42 40 47 40 62 Z"
          fill="var(--color-surface)"
          stroke="var(--color-fg)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
      <path d="M42 34 C48 31 51 25 51 17" fill="none" stroke="var(--color-surface)" strokeWidth="4" strokeLinecap="round" />
      <path d="M10 52 A20 7 0 0 0 50 52" fill="none" stroke="var(--color-fg)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="28" cy="31" r="1.9" fill="var(--color-fg)" />
      <circle cx="36" cy="30" r="1.9" fill="var(--color-fg)" />
      <circle cx="52" cy="8" r="4.5" style={{ fill: "var(--color-accent)" }} />
    </svg>
  );
}
