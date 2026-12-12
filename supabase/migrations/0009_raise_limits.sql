-- 업로드 한도를 늘린다: 사용자당 전사본 10건 → 20건, 한 파일 10,000자 → 15,000자.
-- 화면·서버 쪽 값은 lib/transcript.ts(MAX_TRANSCRIPTS, MAX_CHARS)와 맞춘다.

alter table public.transcripts drop constraint transcripts_char_count_check;
alter table public.transcripts add constraint transcripts_char_count_check check (char_count between 1 and 15000);

alter table public.utterances drop constraint utterances_text_check;
alter table public.utterances add constraint utterances_text_check check (char_length(text) between 1 and 15000);

create or replace function public.limit_transcripts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.transcripts where owner_id = new.owner_id) >= 20 then
    raise exception '전사본은 20건까지 올릴 수 있습니다.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
