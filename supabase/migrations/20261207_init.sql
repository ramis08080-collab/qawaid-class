-- Изучение арабского языка (нахв и сарф): начальная схема.
-- Содержание уроков лежит в репозитории (content/*.json), в базе — только ученики, группы и прогресс.
-- Коды уровней (поле level): сарф — 1–4, нахв — 11–13 (10 + номер уровня).
-- Роли: student (по умолчанию), teacher. Первый зарегистрированный пользователь становится учителем.

create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student','teacher')),
  xp integer not null default 0,
  streak integer not null default 0,
  last_active date,
  tz text not null default 'Europe/Moscow',
  theme text, theme_mode text,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  teacher_id uuid not null references public.profiles on delete cascade,
  invite_code text not null unique default upper(substr(md5(random()::text),1,6)),
  level smallint not null default 1,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (student_id)              -- ученик состоит в одной группе
);

-- прогресс по урокам: лучший результат теста, пройден ли, попытки, решено ли упражнение
create table public.lesson_progress (
  student_id uuid not null references public.profiles on delete cascade,
  level smallint not null,
  lesson smallint not null,
  best smallint not null default 0,
  passed boolean not null default false,
  attempts integer not null default 0,
  practiced integer not null default 0,   -- сколько вопросов упражнений решено верно (всего)
  updated_at timestamptz not null default now(),
  primary key (student_id, level, lesson)
);

create table public.xp_log (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles on delete cascade,
  day date not null,
  source text not null,          -- practice | test | pass
  ref text not null,             -- '1.3'
  amount integer not null,
  created_at timestamptz not null default now()
);
create index on public.xp_log (student_id, day);

create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  key text not null,
  started_at timestamptz not null default now(),
  used_at timestamptz
);

-- ===== вспомогательные функции =====
create or replace function private.is_teacher() returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from profiles where id=auth.uid() and role='teacher') $$;

create or replace function private.teaches(p_student uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (select 1 from group_members m join groups g on g.id=m.group_id where m.student_id=p_student and g.teacher_id=auth.uid()) $$;

create or replace function private.local_today(u uuid) returns date language sql stable security definer set search_path=public as
$$ select (now() at time zone coalesce((select tz from profiles where id=u),'Europe/Moscow'))::date $$;

-- начисление очков + серия дней
create or replace function private.grant_xp(u uuid, p_source text, p_ref text, p_amount int) returns void
language plpgsql security definer set search_path=public as $$
declare d date := private.local_today(u); last date;
begin
  if p_amount <= 0 then return; end if;
  insert into xp_log(student_id,day,source,ref,amount) values (u,d,p_source,p_ref,p_amount);
  select last_active into last from profiles where id=u;
  update profiles set xp = xp + p_amount,
    streak = case when last = d then streak when last = d-1 then streak+1 else 1 end,
    last_active = d
  where id=u;
end $$;

-- новый пользователь → профиль; первый пользователь — учитель
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''),
          case when exists (select 1 from profiles) then 'student' else 'teacher' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.xp_log enable row level security;
alter table public.quiz_sessions enable row level security;

create policy "свой профиль или ученик учителя" on public.profiles for select
  using (id = auth.uid() or private.teaches(id) or private.is_teacher());
create policy "группы: учитель — свои, ученик — своя" on public.groups for select
  using (teacher_id = auth.uid() or exists (select 1 from group_members m where m.group_id=id and m.student_id=auth.uid()));
create policy "учитель создаёт группу" on public.groups for insert with check (teacher_id = auth.uid() and private.is_teacher());
create policy "учитель меняет свою группу" on public.groups for update using (teacher_id = auth.uid());
create policy "участники: своя запись или группа учителя" on public.group_members for select
  using (student_id = auth.uid() or exists (select 1 from groups g where g.id=group_id and g.teacher_id=auth.uid()));
create policy "учитель удаляет из своей группы" on public.group_members for delete
  using (exists (select 1 from groups g where g.id=group_id and g.teacher_id=auth.uid()));
create policy "прогресс: свой или ученика" on public.lesson_progress for select
  using (student_id = auth.uid() or private.teaches(student_id));
create policy "очки: свои или ученика" on public.xp_log for select
  using (student_id = auth.uid() or private.teaches(student_id));
-- запись в lesson_progress, xp_log, quiz_sessions — только через функции ниже

-- ===== функции для приложения =====
create or replace function public.set_my_name(p_name text) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  if length(trim(p_name)) < 2 or length(p_name) > 80 then raise exception 'Введите имя и фамилию'; end if;
  update profiles set full_name = trim(p_name) where id = auth.uid();
end $$;

create or replace function public.join_group(code text) returns uuid language plpgsql security definer set search_path=public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  select id into g from groups where invite_code = upper(trim(code)) and archived_at is null;
  if g is null then raise exception 'Группа с таким кодом не найдена'; end if;
  insert into group_members(group_id, student_id) values (g, auth.uid())
    on conflict (student_id) do update set group_id = excluded.group_id, joined_at = now();
  return g;
end $$;

create or replace function public.quiz_start(p_key text) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); t uuid;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if p_key !~ '^(practice|test):([1-4]|1[1-3])\.[0-9]{1,3}$' then raise exception 'Недопустимые данные'; end if;
  delete from quiz_sessions where student_id=u and started_at < now() - interval '2 days';
  insert into quiz_sessions(student_id, key) values (u, p_key) returning id into t;
  return t;
end $$;

-- итог упражнения или теста. Проверка ответов — в приложении; сервер проверяет сессию и время,
-- хранит лучший результат и начисляет очки:
--   упражнение: 1 очко за верный ответ, не больше 30 очков за урок в день;
--   тест: 2 очка за верный ответ (раз в день на урок), +50 за первое прохождение (порог задаётся в содержании, 85 %).
create or replace function public.lesson_submit(p_token uuid, p_kind text, p_level int, p_lesson int, p_n int, p_ok int, p_pass_pct int default 85)
returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); s quiz_sessions; sc int; r lesson_progress; was boolean; v_ref text := p_level||'.'||p_lesson;
        today_xp int; got int := 0; secs numeric;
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
  select passed into was from lesson_progress where student_id=u and level=p_level and lesson=p_lesson;
  insert into lesson_progress(student_id, level, lesson, best, passed, attempts, practiced)
    values (u, p_level, p_lesson, case when p_kind='test' then sc else 0 end, p_kind='test' and sc>=p_pass_pct,
            case when p_kind='test' then 1 else 0 end, case when p_kind='practice' then p_ok else 0 end)
  on conflict (student_id, level, lesson) do update set
    best = case when p_kind='test' then greatest(lesson_progress.best, sc) else lesson_progress.best end,
    passed = lesson_progress.passed or (p_kind='test' and sc>=p_pass_pct),
    attempts = lesson_progress.attempts + case when p_kind='test' then 1 else 0 end,
    practiced = lesson_progress.practiced + case when p_kind='practice' then p_ok else 0 end,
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

-- рейтинг группы за период
create or replace function public.group_board(p_period text, p_group uuid default null)
returns table(id uuid, full_name text, xp int, passed int) language plpgsql stable security definer set search_path=public as $$
declare u uuid := auth.uid(); g uuid := p_group; d date; d0 date;
begin
  if u is null then raise exception 'Нужно войти'; end if;
  if g is null then select group_id into g from group_members where student_id=u; end if;
  if g is null then return; end if;
  if not (exists (select 1 from groups where groups.id=g and teacher_id=u) or exists (select 1 from group_members where group_id=g and student_id=u)) then
    raise exception 'Группа недоступна'; end if;
  d := private.local_today(u);
  d0 := case p_period when 'day' then d when 'week' then date_trunc('week', d)::date else null end;
  return query select p.id, p.full_name,
    (case when d0 is null then p.xp else coalesce((select sum(l.amount) from xp_log l where l.student_id=p.id and l.day>=d0),0) end)::int,
    (select count(*) from lesson_progress lp where lp.student_id=p.id and lp.passed)::int
  from group_members m join profiles p on p.id=m.student_id where m.group_id=g;
end $$;

grant usage on schema private to authenticated;
revoke all on function public.lesson_submit, public.quiz_start, public.join_group, public.set_my_name, public.group_board from anon;
