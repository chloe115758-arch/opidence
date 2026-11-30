import { THEME_LABEL, type ThemeType } from "@/lib/results";

// 테마 종류 칩. 색은 design-reference.css 토큰 안에서: 불편은 --danger, 니즈는 --acc, 장점은 --ok. 색만으로 구분하지 않게 글자를 함께 쓴다.
const PILL: Record<ThemeType, string> = { pain: "p-disagree", need: "p-agree", strength: "p-ok" };

// 종류가 생기기 전에 만든 결과에는 종류가 없다: 아무것도 그리지 않는다.
export function TypePill({ type }: { type?: ThemeType }) {
  return type && THEME_LABEL[type] ? <span className={`pill ${PILL[type]}`}>{THEME_LABEL[type]}</span> : null;
}
