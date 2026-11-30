-- 0008 v2 결과: AI가 만든 결과(묶음·가설 판정·페르소나·MVP 기능·결론)와 사람이 고친 내용을 담는 표, 그 결과를 만든 기록(하루 한도) 표. "추가만" 한다.
-- v1 Supabase 프로젝트의 SQL Editor에서 한 번 실행한다. 전체가 한 트랜잭션이라 오류가 나면 아무것도 바뀌지 않는다.
-- (예전에 이 번호였던 0008_v2_adopt_v1.sql은 실행하지 않고 폐기했다. 이 파일과 무관하다.)
--
-- 지키는 것: 새 표 2개와 그 표의 트리거·정책·권한만 만든다. 기존 표·칸·함수·트리거·정책·권한은 건드리지 않는다. v1 화면은 이 표를 읽지 않는다.
--
-- v2는 묶음(인사이트)도 이 표에 담는다. v1의 insights·evidence 표는 v1 화면만 쓴다(v2가 고치지도 읽지도 않는다).
-- 이유: 모든 결과에 [수정]과 [다시 만들기]가 필요한데, insights 표에는 수정 권한이 없고 그것을 여는 일은 기존 표를 바꾸는 일이다.
--
-- 근거를 다루는 방식 (v1의 evidence 표와 다른 점)
--   · body(JSON)에는 인용 문장을 넣지 않고 발언 번호(A-04)만 넣는다. 화면은 볼 때마다 그 프로젝트의 원문에서 번호로 문장을 읽어 온다.
--   · 서버가 저장하기 전에 원문과 대조해 없는 번호와 진행자 발언을 뺀다. 화면도 그릴 때 다시 대조한다.
--   · 단, "진행자 발언은 근거가 될 수 없다"를 DB가 직접 막지는 않는다(evidence 표는 외래 키로 막는다). 서버 코드가 막는다.
--     DB까지 막으려면 evidence 표를 넓혀야 하는데 기존 표를 바꾸는 일이라 발표 뒤로 미룬다.

begin;

-- ───────────── 프로젝트별 결과 (종류마다 1행) ─────────────

create table public.project_results (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid(),
  project_id uuid not null,
  -- insights(묶음: 가장 많이 나온 답변은 여기서 참가자 수 순으로 고른다), hypotheses(가설 판정),
  -- persona_goal(목표 기반), persona_behavior(행동 변수), persona_jtbd(JTBD), features(MVP·하면 좋은 기능), conclusion(결론)
  kind       text not null check (kind in ('insights', 'hypotheses', 'persona_goal', 'persona_behavior', 'persona_jtbd', 'features', 'conclusion')),
  body       jsonb not null check (jsonb_typeof(body) = 'object'), -- 지금 보이는 내용. AI가 만든 것을 사람이 고치면 이 값이 바뀐다
  edited     boolean not null default false,                        -- 사람이 고쳤는가. 다시 만들기 전에 확인 창을 띄울지 판단한다
  previous   jsonb check (previous is null or jsonb_typeof(previous) = 'object'), -- 다시 만들기 직전의 내용 1개(되돌리기용, D-08)
  source     jsonb not null default '{}'::jsonb check (jsonb_typeof(source) = 'object'), -- 무엇을 보고 만들었는가(인터뷰 목록, 가설, 앞 단계의 시각). 지금과 다르면 "다시 만들기 필요"(D-09)
  updated_at timestamptz not null default now(),
  unique (project_id, kind),
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade
);

-- 넣거나 고칠 때 시각을 DB가 정한다(낡았는지 판단에 쓰므로 지어낸 시각을 받지 않는다).
create function public.touch_project_results() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger project_results_touch
  before insert or update on public.project_results
  for each row execute function public.touch_project_results();

-- ───────────── 결과를 만든 기록 (AI 호출 한 번 = 1행, 하루 30회) ─────────────
-- analysis_runs와 같은 방식이고 따로 센다. [정리 시작] 한 번이 많게는 5회(묶기, 가설 판정, 페르소나, 기능, 결론)라서 하루 30회 = 전체 정리 6번쯤이다.
-- v2는 analysis_runs(하루 10회)를 쓰지 않는다. 검색은 지금처럼 search_runs(하루 30회)를 쓴다.

create table public.result_runs (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id     uuid references public.projects (id) on delete set null, -- 프로젝트를 지워도 기록은 남는다(지워서 횟수를 되돌릴 수 없게)
  kind           text not null check (char_length(kind) between 1 and 40),
  created_at     timestamptz not null default now(),
  status         text not null default 'running' check (status in ('running', 'ok', 'format_error', 'api_error', 'save_error')),
  prompt_version text not null check (char_length(prompt_version) between 1 and 20),
  model          text not null check (char_length(model) between 1 and 100),
  input_tokens   integer check (input_tokens >= 0),
  output_tokens  integer check (output_tokens >= 0),
  duration_ms    integer check (duration_ms >= 0),
  id_total       integer check (id_total >= 0),    -- AI가 돌려준 발언 번호 수
  id_verified    integer check (id_verified >= 0), -- 참가자 발언과 일치한 수
  dropped        jsonb not null default '[]'::jsonb check (jsonb_typeof(dropped) = 'array')
);

create index result_runs_owner_created_idx on public.result_runs (owner_id, created_at desc);

create function public.limit_result_runs() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now(); -- 시각을 지어내 넣는 것을 막는다
  new.status := 'running';  -- 처음부터 'api_error'로 넣어 횟수에서 빠지는 것을 막는다
  if (
    select count(*) from public.result_runs
    where owner_id = new.owner_id
      and status <> 'api_error'
      and (created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date
  ) >= 30 then
    raise exception '오늘 만들기 30회를 모두 썼습니다.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger result_runs_limit
  before insert on public.result_runs
  for each row execute function public.limit_result_runs();

create function public.lock_finished_result_runs() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'running' then
    raise exception '끝난 기록은 고칠 수 없습니다.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- 결과 칸을 고칠 때만 돈다. 프로젝트 삭제로 project_id가 비워지는 것은 막지 않는다.
create trigger result_runs_lock
  before update of status, input_tokens, output_tokens, duration_ms, id_total, id_verified, dropped
  on public.result_runs
  for each row execute function public.lock_finished_result_runs();

-- ───────────── 권한과 RLS ─────────────

revoke all on public.project_results, public.result_runs from anon, authenticated;

grant select, insert, delete on public.project_results to authenticated;
grant update (body, edited, previous, source) on public.project_results to authenticated;

grant select, insert on public.result_runs to authenticated; -- 삭제 없음: 지워서 하루 한도를 피할 수 없다
grant update (status, input_tokens, output_tokens, duration_ms, id_total, id_verified, dropped) on public.result_runs to authenticated;

alter table public.project_results enable row level security;
alter table public.result_runs     enable row level security;

create policy "내 결과만" on public.project_results
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "내 만들기 기록만" on public.result_runs
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

commit;

-- ───────────── 실행 뒤 확인 (하나씩 실행) ─────────────
--
-- [1] 새 표 2개의 RLS가 켜져 있다. 기대: 2행, rowsecurity가 모두 true
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in ('project_results', 'result_runs');
--
-- [2] 정책 2개가 authenticated에만 걸려 있다. 기대: 2행, roles = {authenticated}
-- select tablename, policyname, roles from pg_policies where schemaname = 'public' and tablename in ('project_results', 'result_runs');
--
-- [3] anon 권한이 없다. 기대: 0행
-- select table_name, privilege_type from information_schema.role_table_grants
-- where table_schema = 'public' and grantee = 'anon' and table_name in ('project_results', 'result_runs');
--
-- [4] 표 권한. 기대: project_results는 DELETE·INSERT·SELECT, result_runs는 INSERT·SELECT (result_runs에 DELETE 없음)
-- select table_name, privilege_type from information_schema.role_table_grants
-- where table_schema = 'public' and grantee = 'authenticated' and table_name in ('project_results', 'result_runs') order by 1, 2;
--
-- [5] 고칠 수 있는 칸. 기대: project_results는 body·edited·previous·source 4개, result_runs는 결과 칸 7개(owner_id, created_at, kind, model 없음)
-- select table_name, column_name from information_schema.column_privileges
-- where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE'
--   and table_name in ('project_results', 'result_runs') order by 1, 2;
--
-- [6] 트리거 3개. 기대: project_results_touch, result_runs_limit, result_runs_lock
-- select tgname from pg_trigger where not tgisinternal and tgrelid in ('public.project_results'::regclass, 'public.result_runs'::regclass) order by 1;
--
-- [7] 기존 것이 그대로다. 실행 전과 후에 같은 숫자가 나와야 한다
-- select (select count(*) from pg_policies where schemaname = 'public') - 2 as policies_before,
--        (select count(*) from public.transcripts) as transcripts, (select count(*) from public.insights) as insights;
