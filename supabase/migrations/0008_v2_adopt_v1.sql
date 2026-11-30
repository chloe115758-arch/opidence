-- 0008 v1 데이터를 기본 프로젝트로 묶기 (제안. 승인 전에는 실행하지 않는다. 0007 다음에 실행한다)
--
-- 방법: 사용자마다, 프로젝트가 없는 행(project_id가 빈 전사본·인사이트)을 그 사용자의 기본 프로젝트
-- "따릉이 앱 인터뷰"에 붙이는 함수 하나. v2 앱이 프로젝트 목록을 열 때 이 함수를 부른다.
--
-- 한 번에 모두 옮기는 SQL 대신 함수로 하는 이유
--   · 발표 전까지 v1이 계속 새 행(project_id 없음)을 만든다. 한 번 옮기는 SQL은 그 뒤의 행을 놓친다.
--   · v1에서 "다시 분석"하면 인사이트가 지워지고 project_id 없이 새로 들어간다. 다음에 v2를 열 때 다시 붙는다.
--   · 익명 사용자는 브라우저마다 다르다. v2는 어차피 지금 사용자의 행만 볼 수 있으므로 사용자가 올 때 붙이면 충분하다.
--
-- v1에 주는 영향: project_id 칸만 채운다. v1은 이 칸을 읽지 않으므로 화면과 동작이 같다.
-- 이 파일도 "추가만" 한다: 새 칸(project_id)에 대한 수정 권한과 새 함수 하나.

begin;

-- project_id 칸만 고칠 수 있다. 다른 칸(원문 포함)의 수정 권한은 여전히 없다.
grant update (project_id) on public.transcripts, public.insights to authenticated;

create function public.adopt_v1_rows() returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
begin
  if (select auth.uid()) is null then
    return null;
  end if;
  if not exists (select 1 from public.transcripts where project_id is null)
     and not exists (select 1 from public.insights where project_id is null) then
    return null; -- 붙일 행이 없다
  end if;

  -- 이 사용자의 가장 오래된 프로젝트를 기본 프로젝트로 쓴다. 없으면 만든다.
  select id into v_project from public.projects order by created_at limit 1;
  if v_project is null then
    insert into public.projects (name) values ('따릉이 앱 인터뷰') returning id into v_project;
  end if;

  update public.transcripts set project_id = v_project where project_id is null;
  update public.insights    set project_id = v_project where project_id is null;
  return v_project;
end;
$$;

revoke all on function public.adopt_v1_rows() from public, anon;
grant execute on function public.adopt_v1_rows() to authenticated;

commit;

-- 실행 뒤 확인
-- [1] 함수가 호출자 권한으로 돈다. 기대: 1행, false
-- select proname, prosecdef from pg_proc where pronamespace = 'public'::regnamespace and proname = 'adopt_v1_rows';
-- [2] 수정 권한은 project_id 칸뿐이다. 기대: 2행(transcripts.project_id, insights.project_id)
-- select table_name, column_name from information_schema.column_privileges
-- where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE'
--   and table_name in ('transcripts', 'insights', 'utterances', 'evidence');
