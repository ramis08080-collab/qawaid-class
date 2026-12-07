-- Сарф: тест урока открывается после упражнений, пройденных не ниже 70%.
-- Точка возврата: прежняя функция сохранена как private.lesson_submit_bak_20261214.
alter table public.lesson_progress add column if not exists practice_best int not null default 0;

do $$ declare d text; begin
  d := pg_get_functiondef('public.lesson_submit(uuid,text,int,int,int,int,int)'::regprocedure);
  d := replace(d, 'FUNCTION public.lesson_submit', 'FUNCTION private.lesson_submit_bak_20261214');
  execute d;
end $$;
revoke all on function private.lesson_submit_bak_20261214(uuid,text,int,int,int,int,int) from public, anon, authenticated;

drop function public.lesson_submit(uuid,text,int,int,int,int,int);
create or replace function public.lesson_submit(p_token uuid, p_kind text, p_level int, p_lesson int, p_n int, p_ok int, p_pass_pct int default 85, p_final boolean default false)
returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); s quiz_sessions; sc int; r lesson_progress; was boolean; v_ref text := p_level||'.'||p_lesson;
        today_xp int; got int := 0; secs numeric; pb int;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if p_kind not in ('practice','test') or not (p_level between 1 and 4 or p_level between 11 and 13) or p_lesson not between 1 and 400
     or p_n not between 1 and 60 or p_ok not between 0 and p_n or p_pass_pct not between 50 and 100 then
    raise exception 'Недопустимые данные'; end if;
  select * into s from quiz_sessions where id=p_token and student_id=u and key=p_kind||':'||v_ref and used_at is null for update;
  if not found then raise exception 'Сессия устарела. Начните заново'; end if;
  update quiz_sessions set used_at=now() where id=p_token;
  secs := extract(epoch from now() - s.started_at);
  if secs < p_n * 1.5 then raise exception 'Слишком быстро — ответы не засчитаны'; end if;
  sc := round(p_ok * 100.0 / p_n);
  select passed, practice_best into was, pb from lesson_progress where student_id=u and level=p_level and lesson=p_lesson;
  -- сарф: тест урока открывается после упражнений на 70% (у итогового экзамена упражнений нет — его проверяет приложение)
  if p_kind='test' and p_level between 1 and 4 and not p_final and not coalesce(was,false) and coalesce(pb,0) < 70 then
    raise exception 'Сначала пройдите упражнения этого урока на 70%%'; end if;
  insert into lesson_progress(student_id, level, lesson, best, passed, attempts, practiced, practice_best)
    values (u, p_level, p_lesson, case when p_kind='test' then sc else 0 end, p_kind='test' and sc>=p_pass_pct,
            case when p_kind='test' then 1 else 0 end, case when p_kind='practice' then p_ok else 0 end, case when p_kind='practice' then sc else 0 end)
  on conflict (student_id, level, lesson) do update set
    best = case when p_kind='test' then greatest(lesson_progress.best, sc) else lesson_progress.best end,
    passed = lesson_progress.passed or (p_kind='test' and sc>=p_pass_pct),
    attempts = lesson_progress.attempts + case when p_kind='test' then 1 else 0 end,
    practiced = lesson_progress.practiced + case when p_kind='practice' then p_ok else 0 end,
    practice_best = case when p_kind='practice' then greatest(lesson_progress.practice_best, sc) else lesson_progress.practice_best end,
    updated_at = now()
  returning * into r;
  if p_kind='practice' then
    select coalesce(sum(amount),0) into today_xp from xp_log where student_id=u and day=private.local_today(u) and source='practice' and xp_log.ref=v_ref;
    got := least(p_ok, greatest(0, 30 - today_xp));
    perform private.grant_xp(u, 'practice', v_ref, got);
  else
    if not exists (select 1 from xp_log where student_id=u and day=private.local_today(u) and source='test' and xp_log.ref=v_ref) then
      got := p_ok * 2; perform private.grant_xp(u, 'test', v_ref, got);
    end if;
    if r.passed and not coalesce(was,false) then perform private.grant_xp(u, 'pass', v_ref, 50); got := got + 50; end if;
  end if;
  return jsonb_build_object('progress', to_jsonb(r), 'score', sc, 'xp', got, 'first_pass', r.passed and not coalesce(was,false));
end $$;

revoke all on function public.lesson_submit(uuid,text,int,int,int,int,int,boolean) from public, anon;
grant execute on function public.lesson_submit(uuid,text,int,int,int,int,int,boolean) to authenticated;
