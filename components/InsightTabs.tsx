"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

// 인사이트 화면의 탭. 서버가 모든 탭의 내용을 한 번에 그려 보내고, 탭을 누르면 서버에 다시 묻지 않고 화면에서 바로 바꾼다.
// 주소의 ?tab=도 함께 바꿔서 새로 고치거나 주소를 공유해도 같은 탭이 열린다.
const Active = createContext("top");

// first: 주소에 ?tab=을 붙이지 않는 첫 탭의 이름(인사이트는 top).
export function InsightTabs({ initial, base, tabs, first = "top", label = "인사이트 보기", children }: { initial: string; base: string; tabs: string[][]; first?: string; label?: string; children: ReactNode }) {
  const [active, setActive] = useState(initial);
  const pick = (key: string) => {
    setActive(key);
    window.history.replaceState(null, "", key === first ? base : `${base}?tab=${key}`);
  };
  return (
    <Active.Provider value={active}>
      <div className="tabs" role="tablist" aria-label={label}>
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" id={`tab-${key}`} className="chip" aria-selected={key === active} aria-controls={`panel-${key}`} onClick={() => pick(key)}>
            {label}
          </button>
        ))}
      </div>
      {children}
    </Active.Provider>
  );
}

// 탭 하나의 내용. 고르지 않은 탭도 화면에 그려 두고 숨기기만 한다(바로 바뀌고, 펼쳐 둔 인용이나 고치던 내용이 남는다).
// 보이는 탭은 display: contents라 안의 카드들이 본문의 간격(24px) 그대로 놓인다.
export function TabPanel({ name, children }: { name: string; children: ReactNode }) {
  const on = useContext(Active) === name;
  return (
    <div role="tabpanel" id={`panel-${name}`} aria-labelledby={`tab-${name}`} className={on ? "contents" : "hidden"}>
      {children}
    </div>
  );
}
