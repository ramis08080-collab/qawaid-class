-- Экзамены и домашние задания учителя, сообщения, управление учениками (по образцу «Класса арабского»).
alter table public.groups add column gender text check (gender in ('m','f'));

-- ===== задания и экзамены =====
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('hw','exam')),
  group_id uuid not null references public.groups on delete cascade,
  teacher_id uuid not null references public.profiles on delete cascade,
  title text not null check (length(title) between 1 and 120),
  level smallint not null check (level between 1 and 4 or level between 11 and 13),
  lesson_from smallint not null check (lesson_from between 1 and 400),
  lesson_to smallint not null check (lesson_to between 1 and 400),
  n smallint not null check (n between 5 and 60),
  minutes smallint check (minutes between 3 and 180),      -- только для экзамена
  open_from date not null default current_date,
  due date not null,
  created_at timestamptz not null default now(),
  check (lesson_from <= lesson_to and open_from <= due)
);
create table public.task_attempts (
  task_id uuid not null references public.tasks on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  n smallint, ok smallint, late boolean not null default false,
  primary key (task_id, student_id)                       -- одна попытка
);
alter table public.tasks enable row level security;
alter table public.task_attempts enable row level security;

create or replace function private.in_group(g uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from group_members where group_id=g and student_id=auth.uid()) $$;
create or replace function private.owns_group(g uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from groups where id=g and teacher_id=auth.uid()) $$;

create policy "задания: учитель группы или её ученик" on public.tasks for select using (private.owns_group(group_id) or private.in_group(group_id));
create policy "задания: создаёт учитель группы" on public.tasks for insert with check (teacher_id = auth.uid() and private.owns_group(group_id));
create policy "задания: удаляет учитель группы" on public.tasks for delete using (private.owns_group(group_id));
create policy "попытки: своя или ученика" on public.task_attempts for select using (student_id = auth.uid() or private.teaches(student_id));

create or replace function public.task_start(p_task uuid) returns timestamptz language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t tasks; d date; st timestamptz;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  select * into t from tasks where id=p_task;
  if not found or not private.in_group(t.group_id) then raise exception 'Задание не найдено'; end if;
  d := private.local_today(u);
  if d < t.open_from then raise exception 'Задание ещё не открыто'; end if;
  if t.kind='exam' and d > t.due then raise exception 'Срок экзамена прошёл'; end if;
  if exists (select 1 from task_attempts where task_id=p_task and student_id=u) then raise exception 'Попытка уже использована'; end if;
  insert into task_attempts(task_id, student_id, late) values (p_task, u, d > t.due) returning started_at into st;
  return st;
end $$;

-- Итог задания. Экзамен очков не даёт; домашнее задание: 3 очка за верный ответ, +20 за 100 %, один раз.
create or replace function public.task_submit(p_task uuid, p_n int, p_ok int) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t tasks; a task_attempts; secs numeric; got int := 0;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  select * into t from tasks where id=p_task;
  select * into a from task_attempts where task_id=p_task and student_id=u for update;
  if t.id is null or a.task_id is null then raise exception 'Задание не найдено'; end if;
  if a.finished_at is not null then raise exception 'Попытка уже использована'; end if;
  if p_n not between 0 and t.n or p_ok not between 0 and p_n then raise exception 'Недопустимые данные'; end if;
  secs := extract(epoch from now() - a.started_at);
  if p_n > 0 and secs < p_n * 1.5 then p_ok := 0; end if;                              -- слишком быстро: ответы не засчитаны
  if t.kind='exam' and secs > t.minutes * 60 + 60 then raise exception 'Время экзамена вышло'; end if;
  update task_attempts set finished_at=now(), n=t.n, ok=p_ok where task_id=p_task and student_id=u;
  if t.kind='hw' then
    got := p_ok * 3 + case when p_ok = t.n then 20 else 0 end;
    perform private.grant_xp(u, 'hw', p_task::text, got);
  end if;
  return jsonb_build_object('xp', got, 'ok', p_ok, 'n', t.n);
end $$;

-- ===== сообщения =====
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles on delete cascade,
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 4000),
  target text not null,                                   -- подпись «кому» для учителя
  created_at timestamptz not null default now()
);
create table public.message_recipients (
  message_id uuid not null references public.messages on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  read_at timestamptz,
  primary key (message_id, student_id)
);
alter table public.messages enable row level security;
alter table public.message_recipients enable row level security;
create or replace function private.is_msg_owner(m uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from messages where id=m and teacher_id=auth.uid()) $$;
create or replace function private.is_msg_recipient(m uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from message_recipients where message_id=m and student_id=auth.uid()) $$;
create policy "сообщения: автор или получатель" on public.messages for select using (teacher_id = auth.uid() or private.is_msg_recipient(id));
create policy "сообщения: удаляет автор" on public.messages for delete using (teacher_id = auth.uid());
create policy "получатели: свой или автор" on public.message_recipients for select using (student_id = auth.uid() or private.is_msg_owner(message_id));

-- p_kind: all | class (p_target = 'm' / 'f') | group (uuid) | student (uuid)
create or replace function public.send_message(p_kind text, p_target text, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); m uuid; cnt int; label text;
begin
  if u is null or not private.is_teacher() then raise exception 'Только для учителя'; end if;
  if length(trim(p_title)) not between 1 and 120 or length(trim(p_body)) not between 1 and 4000 then raise exception 'Проверьте заголовок и текст'; end if;
  label := case p_kind when 'all' then 'Всем ученикам' when 'class' then case p_target when 'm' then 'Мужской класс' else 'Женский класс' end
    when 'group' then 'Группа: ' || coalesce((select name from groups where id=p_target::uuid and teacher_id=u), '?')
    when 'student' then coalesce((select full_name from profiles where id=p_target::uuid), '?') else null end;
  if label is null then raise exception 'Недопустимые данные'; end if;
  insert into messages(teacher_id, title, body, target) values (u, trim(p_title), trim(p_body), label) returning id into m;
  insert into message_recipients(message_id, student_id)
    select m, gm.student_id from group_members gm join groups g on g.id=gm.group_id
    where g.teacher_id=u and (p_kind='all' or (p_kind='class' and g.gender=p_target)
      or (p_kind='group' and g.id=p_target::uuid) or (p_kind='student' and gm.student_id=p_target::uuid));
  get diagnostics cnt = row_count;
  if cnt = 0 then raise exception 'Нет получателей'; end if;
  return m;
end $$;

create or replace function public.mark_messages_read() returns void language sql security definer set search_path=public as
$$ update message_recipients set read_at=now() where student_id=auth.uid() and read_at is null $$;

-- ===== управление учениками =====
create or replace function public.teacher_set_name(p_student uuid, p_name text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not private.teaches(p_student) then raise exception 'Это не ваш ученик'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 80 then raise exception 'Введите имя и фамилию'; end if;
  update profiles set full_name=trim(p_name) where id=p_student;
end $$;

create or replace function public.move_student(p_student uuid, p_group uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if not private.teaches(p_student) or not private.owns_group(p_group) then raise exception 'Можно переводить только между своими группами'; end if;
  update group_members set group_id=p_group, joined_at=now() where student_id=p_student;
end $$;

revoke all on function public.task_start(uuid), public.task_submit(uuid,int,int), public.send_message(text,text,text,text),
  public.mark_messages_read(), public.teacher_set_name(uuid,text), public.move_student(uuid,uuid) from anon;
