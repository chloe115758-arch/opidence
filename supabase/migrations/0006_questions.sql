-- Opidence 리서치 질문: 인사이트의 종류(kind)와 근거의 입장(stance), 함수 replace_insights가 두 값을 받도록 고침
-- Supabase SQL Editor에 전체를 붙여 넣고 한 번 실행한다. 중간에 실패하면 아무것도 바뀌지 않는다.
-- 0001~0005를 먼저 실행한 상태여야 한다. 구조 설명은 docs/db.md에 있다.
-- 순서: 이 SQL을 먼저 실행하고 코드를 나중에 배포한다. 새 열에 기본값이 있어 예전 코드도 그대로 돌아간다.

begin;

-- 인사이트의 종류: cluster = 지금까지의 묶음, answer = 질문 하나의 결과(제목이 질문이다), discovery = 질문 밖의 발견
alter table public.insights add column kind text not null default 'cluster'
  check (kind in ('cluster', 'answer', 'discovery'));

-- 근거의 입장: support = 답을 뒷받침, counter = 답과 다른 말, mixed = 한 발언 안에 양쪽이 함께 있음
-- (묶음과 질문 밖의 발견의 근거는 모두 support다)
alter table public.evidence add column stance text not null default 'support'
  check (stance in ('support', 'counter', 'mixed'));

-- 인사이트를 지우고 새로 넣는 함수. kind와 stance를 받는다(없으면 cluster, support). 나머지는 0002와 같다.
-- create or replace는 권한을 그대로 둔다: anon은 실행할 수 없고 authenticated만 실행할 수 있다.
-- p_clusters 예:
--   [{"kind":"answer","title":"질문","summary":"요약","evidence":[
--      {"returned_id":"A-04","status":"verified","utterance_pk":"<uuid>","stance":"support"},
--      {"returned_id":"C-08","status":"verified","utterance_pk":"<uuid>","stance":"counter"},
--      {"returned_id":"Z-99","status":"not_found","utterance_pk":null,"stance":"support"}]}]
create or replace function public.replace_insights(p_clusters jsonb) returns void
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

  delete from public.insights where owner_id = (select auth.uid()); -- 근거는 on delete cascade로 함께 지워진다

  for c in
    select value, ordinality from jsonb_array_elements(p_clusters) with ordinality
  loop
    insert into public.insights (title, summary, position, kind)
    values (c.value ->> 'title', coalesce(c.value ->> 'summary', ''), c.ordinality, coalesce(c.value ->> 'kind', 'cluster'))
    returning id into new_id;

    insert into public.evidence (insight_id, returned_id, status, utterance_pk, position, stance)
    select new_id, e.value ->> 'returned_id', e.value ->> 'status', (e.value ->> 'utterance_pk')::uuid, e.ordinality,
           coalesce(e.value ->> 'stance', 'support')
    from jsonb_array_elements(coalesce(c.value -> 'evidence', '[]'::jsonb)) with ordinality as e;
  end loop;
end;
$$;

commit;

-- ───────────── 실행 뒤 확인 (SQL Editor에서 하나씩) ─────────────
-- 1) 새 열 두 개와 기본값 (insights.kind 'cluster', evidence.stance 'support' 두 행이 나와야 한다)
--    select table_name, column_name, data_type, column_default from information_schema.columns
--    where table_schema = 'public' and ((table_name = 'insights' and column_name = 'kind') or (table_name = 'evidence' and column_name = 'stance'));
-- 2) 제약 (kind 3가지, stance 3가지)
--    select conrelid::regclass as table_name, pg_get_constraintdef(oid) as definition from pg_constraint
--    where conrelid in ('public.insights'::regclass, 'public.evidence'::regclass) and (pg_get_constraintdef(oid) like '%kind%' or pg_get_constraintdef(oid) like '%stance%');
-- 3) 기존 행이 기본값으로 채워졌는지 (kind는 cluster만, stance는 support만 나와야 한다)
--    select 'insights.kind' as col, kind as value, count(*) from public.insights group by kind
--    union all select 'evidence.stance', stance, count(*) from public.evidence group by stance;
-- 4) 함수 권한이 그대로인지 (anon = false, authenticated = true)
--    select has_function_privilege('anon', 'public.replace_insights(jsonb)', 'execute') as anon,
--           has_function_privilege('authenticated', 'public.replace_insights(jsonb)', 'execute') as authenticated;
-- 5) 질문 형식으로 저장되는지 (아래 전체를 한 번에 실행. 항상 오류로 끝나고 아무것도 바뀌지 않는다. 지금 인사이트가 있는 사용자 한 명의 것을 잠깐 지웠다가 되돌린다)
--    begin;
--    select set_config('request.jwt.claims',
--      json_build_object('sub', coalesce((select owner_id from public.insights order by created_at desc limit 1),
--                                        (select owner_id from public.transcripts order by created_at desc limit 1))::text, 'role', 'authenticated')::text, true);
--    set local role authenticated;
--    do $$
--    declare k text; s text;
--    begin
--      perform public.replace_insights('[
--        {"kind":"answer","title":"확인용 질문","summary":"요약","evidence":[
--          {"returned_id":"Z-01","status":"not_found","utterance_pk":null,"stance":"support"},
--          {"returned_id":"Z-02","status":"not_found","utterance_pk":null,"stance":"counter"},
--          {"returned_id":"Z-03","status":"not_found","utterance_pk":null,"stance":"mixed"}]},
--        {"title":"kind·stance 없이 보낸 묶음","summary":"","evidence":[{"returned_id":"Z-04","status":"not_found","utterance_pk":null}]}]'::jsonb);
--      select string_agg(kind, ',' order by position) into k from public.insights;
--      select string_agg(stance, ',' order by returned_id) into s from public.evidence;
--      raise exception '확인 결과 | kind=% (answer,cluster) | stance=% (support,counter,mixed,support)', k, s;
--    end $$;
--    rollback;
