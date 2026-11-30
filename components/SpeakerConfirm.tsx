"use client";

import { useState } from "react";
import { checkRoles, isFew, summarizeRoles, type Role, type Roles, type SpeakerInfo } from "@/lib/speakers";
import { Banner, Button } from "./ui";

// 화자 확인: 역할을 알 수 없는 전사본에서 화자마다 진행자·참가자를 고른다. 업로드와 서버 액션을 모르는 화면이라
// 나중에 "텍스트 붙여넣기" 미리보기도 같은 모양으로 쓴다(그때는 skipLabel="취소"). 고르기 전에는 아무것도 서버로 보내지 않는다.
// speakers와 defaults는 lib/transcript.ts의 parseTranscript가 돌려준 confirm 값이다. 저장은 부르는 쪽이 한다.
// 역할은 라디오 단추를 칩 모양으로 그린 것이다: Tab으로 들어가 화살표 키로 고른다.
export function SpeakerConfirm({
  title,
  progress,
  notice,
  speakers,
  defaults,
  saveLabel = "이 역할로 저장",
  skipLabel = "이 파일 건너뛰기",
  onSave,
  onSkip,
}: {
  title: string; // 파일 이름 등
  progress?: string; // 여러 파일 중 몇 번째인지. 예: "2/3"
  notice?: string; // 위쪽에 덧붙일 안내
  speakers: SpeakerInfo[];
  defaults: Roles;
  saveLabel?: string;
  skipLabel?: string;
  onSave: (roles: Roles) => void;
  onSkip: () => void;
}) {
  const [roles, setRoles] = useState<Roles>(defaults);
  const problems = checkRoles(speakers, roles);
  const sum = summarizeRoles(speakers, roles);
  // 규칙이 처음 말한 화자를 진행자로 미리 골랐을 때만 그렇게 알린다(표기가 알려 주는 역할만 있으면 그냥 확인을 부탁한다)
  const guessedModerator = speakers.some((s) => s.known === null && defaults[s.key] === "moderator");

  return (
    <section aria-label="화자 확인" className="flex flex-col gap-3.5 text-left">
      <div>
        <div className="card-h">
          <h2>화자를 확인해 주세요</h2>
          {progress && <span className="muted s13">{progress}</span>}
        </div>
        <p className="mt-1 font-medium break-all text-fg-2">{title}</p>
        {notice && <p className="mt-2 text-fg-2">{notice}</p>}
        <p className="mt-2 text-fg-2">{guessedModerator ? "처음 말한 화자를 진행자로 미리 골랐어요. 맞는지 확인해 주세요." : "미리 고른 역할이 맞는지 확인해 주세요."}</p>
      </div>

      {speakers.map((s) => (
        <fieldset key={s.key} className={`spk min-w-0 ${isFew(s) ? "warn" : ""}`}>
          <legend className="sr-only">{s.token}의 역할</legend>
          <div className="row flex-wrap">
            <b className="break-all">{s.token}</b>
            <span className="muted small">발언 {s.count}개</span>
          </div>
          <p className="m-0 break-words text-fg-2">{s.first ? `“${s.first}”` : "내용 없음"}</p>
          {isFew(s) && <p className="small m-0 text-warn">{s.count}줄뿐이라 인식 오류일 수 있어요. 진행자로 고르면 원문은 남고 근거에서만 빠져요.</p>}
          <div className="tabs">
            {(["moderator", "participant"] as Role[]).map((role) => (
              <label key={role} className="chip tap-y">
                <input type="radio" className="sr-only" name={`role-${s.key}`} checked={roles[s.key] === role} onChange={() => setRoles((r) => ({ ...r, [s.key]: role }))} />
                {role === "moderator" ? "진행자" : "참가자"}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="s13 text-fg-2" aria-live="polite">
        <p className="m-0">
          진행자 {sum.moderators}명 · 참가자 {sum.participants}명 (참가자는 한 사람으로 합쳐서 저장해요)
        </p>
        {sum.moderatorUtterances > 0 && <p className="m-0">진행자로 고른 발언 {sum.moderatorUtterances}개는 근거로 쓰지 않아요.</p>}
      </div>

      {problems.length > 0 && (
        <Banner alert>
          <b>이 역할로는 저장할 수 없어요.</b> {problems.map((p) => p.message).join(" ")}
        </Banner>
      )}

      <div className="acts items-center">
        <Button disabled={problems.length > 0} onClick={() => onSave(roles)}>
          {saveLabel}
        </Button>
        <Button variant="sec" onClick={onSkip}>
          {skipLabel}
        </Button>
        <span className="muted small min-w-0 flex-1 basis-48">저장하면 바꿀 수 없어요. 다르면 지우고 다시 올려야 해요.</span>
      </div>
    </section>
  );
}
