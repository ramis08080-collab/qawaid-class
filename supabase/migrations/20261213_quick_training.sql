-- Быстрая тренировка: вопросы из пройденного; 1 очко за верный ответ, не больше 10 очков в день.
create or replace function public.quiz_start(p_key text) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t uuid;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if p_key !~ '^((practice|test):([1-4]|1[1-3])\.[0-9]{1,3}|daily|quick)$' then raise exception 'Недопустимые данные'; end if;
  delete from quiz_sessions where student_id=u and started_at < now() - interval '2 days';
  insert into quiz_sessions(student_id, key) values (u, p_key) returning id into t;
  return t;
end $$;

create or replace function public.quick_submit(p_token uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); s quiz_sessions; n int; k int; d date; today_xp int; got int := 0;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Недопустимые данные'; end if;
  n := jsonb_array_length(p_items);
  if n not between 3 and 20 then raise exception 'Недопустимые данные'; end if;
  select * into s from quiz_sessions where id=p_token and student_id=u and key='quick' and used_at is null for update;
  if not found then raise exception 'Сессия устарела. Начните заново'; end if;
  update quiz_sessions set used_at=now() where id=p_token;
  if extract(epoch from now() - s.started_at) < n * 1.5 then raise exception 'Слишком быстро — ответы не засчитаны'; end if;
  select count(*) into k from jsonb_array_elements(p_items) e where coalesce((e->>'ok')::boolean,false);
  perform private.record_answers(u, p_items);
  d := private.local_today(u);
  select coalesce(sum(amount),0) into today_xp from xp_log where student_id=u and day=d and source='quick';
  got := least(k, greatest(0, 10 - today_xp));
  perform private.grant_xp(u, 'quick', d::text, got);
  return jsonb_build_object('xp', got, 'n', n, 'ok', k);
end $$;
revoke execute on function public.quiz_start(text), public.quick_submit(uuid, jsonb) from public, anon;
grant execute on function public.quiz_start(text), public.quick_submit(uuid, jsonb) to authenticated;
