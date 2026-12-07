-- Экзамен и задание как в «Классе арабского»: набор уроков из разных уровней, время открытия и закрытия,
-- проходной балл, показ результата после закрытия, выдача только выбранным ученикам.
alter table public.tasks
  add column lessons text[] not null default '{}' check (cardinality(lessons) <= 700),   -- 'уровень.урок', например '11.5'
  add column pass_pct smallint not null default 0 check (pass_pct between 0 and 100),    -- 0 — без проходного балла
  add column show_results boolean not null default true,
  add column students uuid[];                                                            -- null — всей группе
alter table public.tasks alter column open_from drop default;
alter table public.tasks alter column open_from type timestamptz using open_from::timestamptz;
alter table public.tasks alter column due type timestamptz using (due + 1)::timestamptz;
alter table public.tasks alter column open_from set default now();

drop policy "задания: учитель группы или её ученик" on public.tasks;
create policy "задания: учитель группы или её ученик" on public.tasks for select
  using (private.owns_group(group_id) or (private.in_group(group_id) and (students is null or auth.uid() = any(students))));

create or replace function public.task_start(p_task uuid) returns timestamptz language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t tasks; st timestamptz;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  select * into t from tasks where id=p_task;
  if not found or not private.in_group(t.group_id) or (t.students is not null and not (u = any(t.students))) then raise exception 'Задание не найдено'; end if;
  if now() < t.open_from then raise exception 'Задание ещё не открыто'; end if;
  if t.kind='exam' and now() > t.due then raise exception 'Срок экзамена прошёл'; end if;
  if exists (select 1 from task_attempts where task_id=p_task and student_id=u) then raise exception 'Попытка уже использована'; end if;
  insert into task_attempts(task_id, student_id, late) values (p_task, u, now() > t.due) returning started_at into st;
  return st;
end $$;
revoke execute on function public.task_start(uuid) from public, anon;
grant execute on function public.task_start(uuid) to authenticated;
