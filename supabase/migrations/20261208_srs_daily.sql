-- Интервальное повторение вопросов и дневная норма (по образцу «Класса арабского»).
alter table public.profiles add column daily_goal int not null default 15 check (daily_goal in (10,15,20,30));

create table public.question_progress (
  student_id uuid not null references public.profiles on delete cascade,
  qid text not null,                       -- id вопроса из content/*.json, например 3.8.12 или n1.b3.2.5
  stage int not null default 1,
  interval_days int not null default 1,
  due date not null,
  lapses int not null default 0,
  seen int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (student_id, qid)
);
create index question_progress_due on public.question_progress (student_id, due);

create table public.daily_log (
  student_id uuid not null references public.profiles on delete cascade,
  day date not null,
  goal int not null, n int not null, ok int not null,
  created_at timestamptz not null default now(),
  primary key (student_id, day)
);

alter table public.question_progress enable row level security;
alter table public.daily_log enable row level security;
create policy "повторение: своё или ученика" on public.question_progress for select
  using (student_id = auth.uid() or private.teaches(student_id));
create policy "норма: своя или ученика" on public.daily_log for select
  using (student_id = auth.uid() or private.teaches(student_id));

-- Правила интервалов:
--   новый вопрос: верно — через 3 дня, ошибка — завтра;
--   верно в срок — интервал × 2 (не больше 180 дней); верно раньше срока — без изменений;
--   ошибка — интервал / 4 (не меньше 1), показ завтра, lapses + 1.
--   стадия по интервалу: <3 → 1, <7 → 2, <14 → 3, <30 → 4, иначе 5.
create or replace function private.record_answers(u uuid, p_items jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare d date := private.local_today(u); it jsonb; v_qid text; v_ok boolean; r question_progress; iv int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    v_qid := it->>'id'; v_ok := coalesce((it->>'ok')::boolean, false);
    if v_qid is null or v_qid !~ '^([1-4]\.[0-9]{1,2}\.[0-9]{1,3}|n[1-3](\.[a-z0-9]{1,6}){2,3})$' then continue; end if;
    select * into r from question_progress where student_id=u and qid=v_qid for update;
    if not found then
      iv := case when v_ok then 3 else 1 end;
      insert into question_progress(student_id,qid,stage,interval_days,due,lapses)
        values (u, v_qid, case when iv<3 then 1 else 2 end, iv, d+iv, case when v_ok then 0 else 1 end);
    else
      if v_ok then
        if r.due > d then update question_progress set seen=seen+1, updated_at=now() where student_id=u and qid=v_qid; continue; end if;
        iv := least(180, r.interval_days*2);
        update question_progress set interval_days=iv, due=d+iv, seen=seen+1, updated_at=now(),
          stage = case when iv<3 then 1 when iv<7 then 2 when iv<14 then 3 when iv<30 then 4 else 5 end
          where student_id=u and qid=v_qid;
      else
        iv := greatest(1, r.interval_days/4);
        update question_progress set interval_days=iv, due=d+1, lapses=lapses+1, seen=seen+1, updated_at=now(),
          stage = case when iv<3 then 1 when iv<7 then 2 when iv<14 then 3 when iv<30 then 4 else 5 end
          where student_id=u and qid=v_qid;
      end if;
    end if;
  end loop;
end $$;

-- ответы из упражнений и тестов урока → в повторение
create or replace function public.record_answers(p_items jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 80 then raise exception 'Недопустимые данные'; end if;
  perform private.record_answers(u, p_items);
end $$;

create or replace function public.set_daily_goal(p_goal int) returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  if p_goal not in (10,15,20,30) then raise exception 'Недопустимые данные'; end if;
  update profiles set daily_goal=p_goal where id=auth.uid();
end $$;

create or replace function public.quiz_start(p_key text) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t uuid;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if p_key !~ '^((practice|test):([1-4]|1[1-3])\.[0-9]{1,3}|daily)$' then raise exception 'Недопустимые данные'; end if;
  delete from quiz_sessions where student_id=u and started_at < now() - interval '2 days';
  insert into quiz_sessions(student_id, key) values (u, p_key) returning id into t;
  return t;
end $$;

-- повторение дня: записывает ответы; первая за день выполненная норма — +50 очков
create or replace function public.daily_submit(p_token uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); s quiz_sessions; n int; k int; d date; g int; got int := 0; first boolean := false;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Недопустимые данные'; end if;
  n := jsonb_array_length(p_items);
  if n not between 3 and 60 then raise exception 'Недопустимые данные'; end if;
  select * into s from quiz_sessions where id=p_token and student_id=u and key='daily' and used_at is null for update;
  if not found then raise exception 'Сессия устарела. Начните заново'; end if;
  update quiz_sessions set used_at=now() where id=p_token;
  if extract(epoch from now() - s.started_at) < n * 1.5 then raise exception 'Слишком быстро — ответы не засчитаны'; end if;
  select count(*) into k from jsonb_array_elements(p_items) e where coalesce((e->>'ok')::boolean,false);
  perform private.record_answers(u, p_items);
  d := private.local_today(u); select daily_goal into g from profiles where id=u;
  if not exists (select 1 from daily_log where student_id=u and day=d) then
    insert into daily_log(student_id,day,goal,n,ok) values (u,d,g,n,k);
    first := true; got := 50; perform private.grant_xp(u, 'norm', d::text, 50);
  end if;
  return jsonb_build_object('xp', got, 'first', first, 'n', n, 'ok', k);
end $$;

revoke all on function public.record_answers(jsonb), public.set_daily_goal(int), public.daily_submit(uuid, jsonb) from anon;
