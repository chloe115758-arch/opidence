-- 0007 v2 프로젝트: v1 구조(0001~0005) 위에 프로젝트와 가설을 "추가만" 한다.
-- v1 Supabase 프로젝트의 SQL Editor에서 한 번 실행한다. 전체가 한 트랜잭션이라 오류가 나면 아무것도 바뀌지 않는다.
--
-- 지키는 것 (12/1 발표 전까지 v1 배포가 같은 DB를 쓴다)
--   · 새 표, 새 칸, 새 함수만 만든다. 기존 표·칸·제약·함수·트리거·정책·권한은 지우거나 바꾸지 않는다.
--   · 새 칸은 모두 비어 있어도 되거나 기본값이 있다. v1이 지금처럼 넣는 행은 그대로 들어간다.
--   · 0006_questions.sql은 실행하지 않는다. 0006이 더하려던 두 칸(kind, stance)은 여기서 더하고,
--     0006이 고치려던 기존 함수 replace_insights는 건드리지 않는다(같은 일을 새 함수가 한다).
--
-- 발표 전까지 남는 v1 제한 (기존 제약이라 지금은 바꾸지 않는다)
--   · 전사본은 사용자당 10건, 참가자 라벨과 발언 ID는 사용자 안에서 겹칠 수 없다(프로젝트가 달라도).
--   · 근거가 같은 프로젝트의 발언인지는 DB가 아니라 서버 코드가 확인한다(진행자·남의 발언 차단은 DB 그대로).

begin;

-- ───────────── 새 표: 프로젝트, 가설 ─────────────

create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  purpose    text not null default '' check (char_length(purpose) <= 120), -- 리서치 목적. 선택(D-01)
  created_at timestamptz not null default now(),
  unique (id, owner_id) -- 아래 칸들이 (프로젝트, 소유자)를 함께 참조하게 하려고 둔다
);

create table public.hypotheses (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid(),
  project_id uuid not null,
  position   integer not null check (position between 1 and 3), -- 프로젝트당 3개까지(D-01)
  text       text not null check (char_length(text) between 1 and 200),
  unique (project_id, position),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

revoke all on public.projects, public.hypotheses from anon, authenticated;
grant select, insert, delete on public.projects, public.hypotheses to authenticated;
grant update (name, purpose) on public.projects to authenticated;

alter table public.projects   enable row level security;
alter table public.hypotheses enable row level security;

create policy "내 프로젝트만" on public.projects
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "내 가설만" on public.hypotheses
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- ───────────── 기존 표에 새 칸 ─────────────
-- project_id가 비어 있는 행 = v1이 만든 행. v1은 이 칸을 읽지도 쓰지도 않는다.

alter table public.transcripts
  add column project_id uuid,
  add constraint transcripts_project_fk
    foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;

alter table public.insights
  add column project_id uuid,
  add constraint insights_project_fk
    foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade;

-- 기록은 프로젝트를 지워도 남는다(지워서 하루 횟수를 되돌릴 수 없게). project_id만 비운다.
alter table public.analysis_runs add column project_id uuid references public.projects (id) on delete set null;
alter table public.search_runs   add column project_id uuid references public.projects (id) on delete set null;

-- 0006이 더하려던 두 칸. 기본값이 있어 v1이 넣는 행은 cluster / support가 된다.
alter table public.insights add column if not exists kind text not null default 'cluster'
  check (kind in ('cluster', 'answer', 'discovery'));
alter table public.evidence add column if not exists stance text not null default 'support'
  check (stance in ('support', 'counter', 'mixed'));

create index transcripts_project_idx on public.transcripts (project_id);
create index insights_project_idx    on public.insights (project_id);

-- ───────────── 새 함수 (모두 호출한 사용자의 권한으로 실행: RLS, 외래 키, v1의 제한이 그대로 적용된다) ─────────────

-- 가설을 통째로 바꾼다(지우고 다시 넣기를 한 트랜잭션으로).
create function public.set_hypotheses(p_project uuid, p_texts text[]) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.hypotheses where project_id = p_project;
  insert into public.hypotheses (project_id, position, text)
  select p_project, t.ordinality, t.value
  from unnest(coalesce(p_texts, '{}'::text[])) with ordinality as t(value, ordinality);
end;
$$;

-- save_transcript의 프로젝트판. 전사본과 발언을 한 트랜잭션으로 저장한다.
create function public.save_project_transcript(
  p_project uuid,
  p_label text,
  p_meta text,
  p_char_count integer,
  p_utterances jsonb
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_project is null then
    raise exception '프로젝트를 골라야 저장할 수 있습니다.' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_utterances) is distinct from 'array' or jsonb_array_length(p_utterances) = 0 then
    raise exception '발언이 없는 전사본은 저장할 수 없습니다.' using errcode = 'check_violation';
  end if;

  insert into public.transcripts (project_id, participant_label, meta, char_count)
  values (p_project, p_label, p_meta, p_char_count)
  returning id into v_id;

  insert into public.utterances (transcript_id, utterance_id, seq, speaker_role, text)
  select v_id, u ->> 'utterance_id', (u ->> 'seq')::integer, u ->> 'speaker_role', u ->> 'text'
  from jsonb_array_elements(p_utterances) as u;
end;
$$;

-- replace_insights의 프로젝트판. 이 프로젝트의 인사이트만 지우고 새로 넣는다(다른 프로젝트와 v1 행은 그대로).
create function public.replace_project_insights(p_project uuid, p_clusters jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c record;
  new_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception '로그인한 사용자만 저장할 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  if p_project is null then
    raise exception '프로젝트를 골라야 저장할 수 있습니다.' using errcode = 'check_violation';
  end if;

  delete from public.insights where project_id = p_project; -- 근거는 on delete cascade로 함께 지워진다

  for c in
    select value, ordinality from jsonb_array_elements(p_clusters) with ordinality
  loop
    insert into public.insights (project_id, title, summary, position, kind)
    values (p_project, c.value ->> 'title', coalesce(c.value ->> 'summary', ''), c.ordinality,
            coalesce(c.value ->> 'kind', 'cluster'))
    returning id into new_id;

    insert into public.evidence (insight_id, returned_id, status, utterance_pk, position, stance)
    select new_id, e.value ->> 'returned_id', e.value ->> 'status', (e.value ->> 'utterance_pk')::uuid, e.ordinality,
           coalesce(e.value ->> 'stance', 'support')
    from jsonb_array_elements(coalesce(c.value -> 'evidence', '[]'::jsonb)) with ordinality as e;
  end loop;
end;
$$;

-- match_utterances의 프로젝트판. 이 프로젝트의 참가자 발언 안에서만 찾는다.
create function public.match_project_utterances(
  p_project uuid,
  query_embedding extensions.vector(1536),
  p_model text,
  match_count integer default 20
) returns table (utterance_pk uuid, similarity double precision)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.utterance_pk,
         1 - (e.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.utterance_embeddings e
  join public.utterances u on u.id = e.utterance_pk
  join public.transcripts t on t.id = u.transcript_id
  where t.project_id = p_project and e.model = p_model
  order by e.embedding operator(extensions.<=>) query_embedding
  limit least(greatest(match_count, 1), 30);
$$;

revoke all on function public.set_hypotheses(uuid, text[]) from public, anon;
revoke all on function public.save_project_transcript(uuid, text, text, integer, jsonb) from public, anon;
revoke all on function public.replace_project_insights(uuid, jsonb) from public, anon;
revoke all on function public.match_project_utterances(uuid, extensions.vector, text, integer) from public, anon;
grant execute on function public.set_hypotheses(uuid, text[]) to authenticated;
grant execute on function public.save_project_transcript(uuid, text, text, integer, jsonb) to authenticated;
grant execute on function public.replace_project_insights(uuid, jsonb) to authenticated;
grant execute on function public.match_project_utterances(uuid, extensions.vector, text, integer) to authenticated;

commit;

-- ───────────── 실행 뒤 확인 (하나씩 실행) ─────────────
--
-- [1] 새 표 2개의 RLS가 켜져 있다. 기대: 2행, rowsecurity가 모두 true
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in ('projects', 'hypotheses');
--
-- [2] 새 정책 2개가 authenticated에만 걸려 있다. 기대: 2행, roles = {authenticated}
-- select tablename, policyname, roles from pg_policies where schemaname = 'public' and tablename in ('projects', 'hypotheses');
--
-- [3] 새 표에 anon 권한이 없다. 기대: 0행
-- select table_name, privilege_type from information_schema.role_table_grants
-- where table_schema = 'public' and grantee = 'anon' and table_name in ('projects', 'hypotheses');
--
-- [4] 새 칸 6개가 생겼다. 기대: 6행. project_id 4개는 is_nullable = YES, kind와 stance는 기본값이 'cluster', 'support'
-- select table_name, column_name, is_nullable, column_default from information_schema.columns
-- where table_schema = 'public' and column_name in ('project_id', 'kind', 'stance')
--   and table_name in ('transcripts', 'insights', 'evidence', 'analysis_runs', 'search_runs') order by 1, 2;
--
-- [5] 새 함수 4개가 호출자 권한으로 돈다. 기대: 4행, security_definer가 모두 false
-- select proname, prosecdef as security_definer from pg_proc
-- where pronamespace = 'public'::regnamespace and proname in
--   ('set_hypotheses', 'save_project_transcript', 'replace_project_insights', 'match_project_utterances') order by 1;
--
-- [6] v1 것이 그대로다. 기대: 함수 3행(save_transcript, replace_insights, match_utterances), 정책은 표 7개에 1개씩 7행
-- select proname, pronargs from pg_proc where pronamespace = 'public'::regnamespace
--   and proname in ('save_transcript', 'replace_insights', 'match_utterances') order by 1;
-- select tablename, policyname from pg_policies where schemaname = 'public'
--   and tablename not in ('projects', 'hypotheses') order by 1;
--
-- [7] 기존 데이터가 그대로다. 실행 전과 후에 같은 숫자가 나와야 한다
-- select (select count(*) from public.transcripts) as transcripts, (select count(*) from public.utterances) as utterances,
--        (select count(*) from public.insights) as insights, (select count(*) from public.evidence) as evidence;
