// JTBD 스토리보드의 컷 그림. 오피던스 캐릭터(components/illust.ts의 logo와 같은 몸)가 장면마다 다른 팔과 소품으로 나온다.
// AI는 그림을 그리지 않고 장면 이름(lib/results.ts의 SCENES)만 고른다. 색은 밝은 바탕에 맞춘 고정 값이다(그림 칸의 바탕도 고정).
import type { Scene } from "@/lib/results";

const INK = "#16181D", WHITE = "#FFFFFF", SHADE = "#C9CDD2", ACC = "#3366FF", WARN = "#B86B0D", WARN_BG = "#FFF5E5", OK = "#1A8059", OK_BG = "#E5F5ED";
const ink = `fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`;
const paper = `fill="${WHITE}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"`;
const soft = `fill="none" stroke="${SHADE}" stroke-width="2.6" stroke-linecap="round"`;

// 팔(캐릭터 좌표). 검은 굵은 선 위에 흰 선을 겹쳐 몸과 같은 "흰 몸 + 검은 테두리"의 통통한 팔로 보이게 한다.
const FWD = "M36 38 C40 38.5 45 38 49 36 C53 34 56 32 58 29"; // 앞으로 뻗는다
const LOW = "M36 40 C41 41 46 41 50 40 C53 39 55 38 57 37"; // 낮게 뻗는다
const UP = "M36 37 C38 36.5 40 35.5 42 34 C48 31 51 25 51 17"; // 위로 든다
const LEFT_UP = "M26 40 C23 39 21 37 20 35 C17 30 16 24 18 18"; // 왼팔을 든다
const HEAD = "M36 39 C41 40 45 38 46 34 C47 31 46 28 44 26"; // 머리를 긁적인다

// 캐릭터. 화면 좌표로는 몸이 x 33~69, y 54~107에 놓인다(오른쪽이 소품 자리).
function guy(arms: string[], face = "") {
  const tube = (color: string, width: number) => arms.map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`).join("");
  return `<g transform="translate(14,34) scale(1.2)"><ellipse cx="30" cy="52" rx="20" ry="7" fill="${SHADE}" stroke="${INK}" stroke-width="2.5"/>${tube(INK, 9)}<g clip-path="url(#sc)"><path d="M19 62 C18 46 16 28 27 21 C37 15 46 24 44 34 C43 42 40 47 40 62 Z" ${paper}/></g>${tube(WHITE, 4)}<path d="M10 52 A20 7 0 0 0 50 52" ${ink}/><circle cx="28" cy="31" r="1.9" fill="${INK}"/><circle cx="36" cy="30" r="1.9" fill="${INK}"/>${face}</g>`;
}
const svg = (inner: string) => `<svg viewBox="0 0 160 120" aria-hidden="true"><defs><clipPath id="sc"><path d="M-50 -50 H250 V52 H50 A20 7 0 0 1 10 52 H-50 Z"/></clipPath></defs>${inner}</svg>`;
const text = (x: number, y: number, size: number, fill: string, s: string) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="middle" font-family="inherit">${s}</text>`;

// 장면마다: 뒤에 놓이는 소품 + 캐릭터 + 앞에 놓이는 소품(손에 든 것).
export const SCENE_SVG: Record<Scene, string> = {
  // 시계와 바람 선: 시간에 쫓긴다
  hurry: svg(`<path d="M4 66 H18 M0 78 H14 M6 90 H18" ${soft}/><circle cx="120" cy="46" r="21" ${paper}/><path d="M120 31 V34 M120 58 V61 M105 46 H108 M132 46 H135" ${soft}/><path d="M120 35 V46 L129 52" ${ink}/>${guy([UP])}<path d="M86 44 q3 5 0 7 q-3 -2 0 -7 Z" fill="${ACC}"/>`),
  // 손에 든 휴대폰과 알림: 앱이나 화면에서 확인한다
  phone: svg(`${guy([FWD])}<rect x="78" y="36" width="27" height="44" rx="5" ${paper}/><circle cx="91.5" cy="50" r="5" fill="${ACC}"/><path d="M85 62 H98 M85 69 H94" ${soft}/><rect x="116" y="28" width="36" height="24" rx="6" ${paper}/><circle cx="125" cy="40" r="3" fill="${ACC}"/><path d="M132 37 H145 M132 44 H141" ${soft}/>`),
  // 돋보기와 목록: 찾거나 살펴본다
  search: svg(`<path d="M128 30 H154 M128 42 H148 M128 54 H154 M128 66 H144" ${soft}/>${guy([FWD])}<path d="M84 69 L96 57" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><circle cx="106" cy="46" r="14" fill="${WHITE}" stroke="${INK}" stroke-width="3.2"/><path d="M99 43 H110 M99 50 H106" ${soft}/>`),
  // 모래시계와 말줄임표: 기다린다
  wait: svg(`<path d="M104 32 H134 M104 84 H134" ${ink}/><path d="M108 32 C108 50 130 64 130 84 H108 C108 64 130 50 130 32 Z" ${paper}/><path d="M113 80 L119 70 L125 80 Z" fill="${ACC}"/>${guy([])}<circle cx="42" cy="44" r="2.4" fill="${INK}"/><circle cx="51" cy="44" r="2.4" fill="${INK}"/><circle cx="60" cy="44" r="2.4" fill="${INK}"/>`),
  // 물음표와 긁적이는 손: 헷갈리거나 모른다
  confused: svg(`${text(118, 72, 60, INK, "?")}${text(144, 40, 26, SHADE, "?")}${guy([HEAD])}`),
  // 경고 표지와 가로막: 막히거나 오류가 난다
  blocked: svg(`<path d="M118 20 L142 60 H94 Z" fill="${WARN_BG}" stroke="${WARN}" stroke-width="2.5" stroke-linejoin="round"/><path d="M118 34 V46 M118 52 V52.5" fill="none" stroke="${WARN}" stroke-width="3" stroke-linecap="round"/><path d="M98 86 V102 M140 86 V102" ${ink}/><rect x="90" y="74" width="58" height="12" rx="3" ${paper}/><path d="M102 86 L108 74 M118 86 L124 74 M134 86 L140 74" ${ink}/>${guy([LOW])}`),
  // 점선으로 그린 빈 칸: 있어야 할 것이 없다
  missing: svg(`<rect x="94" y="38" width="52" height="52" rx="6" fill="none" stroke="${SHADE}" stroke-width="2.6" stroke-dasharray="6 6"/>${text(120, 73, 28, SHADE, "0")}${guy([FWD])}`),
  // 카드와 동전: 돈이나 요금
  pay: svg(`<circle cx="128" cy="38" r="16" ${paper}/>${text(128, 44, 17, INK, "₩")}${guy([FWD])}<rect x="78" y="56" width="36" height="24" rx="4" ${paper}/><path d="M78 64 H114" ${ink}/><path d="M84 73 H94" ${soft}/>`),
  // 지도 핀과 점선 길: 이동한다
  move: svg(`<path d="M82 102 C98 106 120 100 127 78" fill="none" stroke="${SHADE}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="2 7"/><path d="M127 74 C115 58 111 51 111 44 A16 16 0 1 1 143 44 C143 51 139 58 127 74 Z" ${paper}/><circle cx="127" cy="44" r="5.5" fill="${ACC}"/>${guy([FWD])}`),
  // 말풍선 둘: 묻거나 이야기한다
  talk: svg(`<path d="M100 22 H130 Q138 22 138 30 V40 Q138 48 130 48 H110 L99 59 L102 48 H100 Q92 48 92 40 V30 Q92 22 100 22 Z" ${paper}/><path d="M101 31 H129 M101 39 H121" ${soft}/><path d="M122 62 H146 Q152 62 152 68 V76 Q152 82 146 82 H143 L146 90 L136 82 H122 Q116 82 116 76 V68 Q116 62 122 62 Z" fill="${SHADE}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>${guy([UP])}`),
  // 체크 표시와 두 팔 만세: 해냈다
  done: svg(`<circle cx="124" cy="48" r="21" fill="${OK_BG}" stroke="${OK}" stroke-width="2.5"/><path d="M113 48 L121 56 L136 40" fill="none" stroke="${OK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="98" cy="24" r="2.6" fill="${ACC}"/><circle cx="150" cy="76" r="2.6" fill="${ACC}"/><circle cx="102" cy="82" r="2.2" fill="${SHADE}"/>${guy([LEFT_UP, UP])}`),
  // 방패와 웃는 얼굴: 마음이 놓인다
  relax: svg(`<path d="M122 22 L144 31 V50 C144 65 135 76 122 82 C109 76 100 65 100 50 V31 Z" ${paper}/><path d="M112 51 L119 58 L132 44" fill="none" stroke="${OK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>${guy([], `<path d="M29 35.5 Q32.5 38.5 36 35" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`)}`),
  // 카드 두 장 중 하나를 가리킨다: 고르거나 비교한다
  compare: svg(`<rect x="92" y="32" width="27" height="44" rx="5" fill="${WHITE}" stroke="${ACC}" stroke-width="3.2"/><path d="M99 44 H112 M99 52 H108" ${soft}/><circle cx="105.5" cy="64" r="3.5" fill="${ACC}"/><rect x="126" y="32" width="27" height="44" rx="5" ${paper}/><path d="M133 44 H146 M133 52 H142" ${soft}/>${guy([FWD])}`),
  // 문서와 연필: 적거나 입력한다
  record: svg(`<rect x="98" y="22" width="46" height="60" rx="5" ${paper}/><path d="M107 36 H135 M107 46 H135 M107 56 H125" ${soft}/>${guy([FWD])}<path d="M82 71 L102 57" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M82 71 L102 57" fill="none" stroke="${ACC}" stroke-width="2.6" stroke-linecap="round"/>`),
};
