-- Уведомления (Web Push): подписки устройств, ключи сервера (создаёт серверная функция push), расписание напоминаний.
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null,
  created_at timestamptz not null default now(), last_ok timestamptz);
create index if not exists push_subs_user on public.push_subs(user_id);
alter table public.push_subs enable row level security;
drop policy if exists push_subs_select_own on public.push_subs;
create policy push_subs_select_own on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subs from anon, authenticated;
grant select on public.push_subs to authenticated;

-- Подписать это устройство на уведомления текущего пользователя (устройство переходит к тому, кто вошёл последним)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Войдите в приложение'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 2000 or length(p_p256dh) not between 80 and 100 or length(p_auth) not between 16 and 40 then raise exception 'Недопустимые данные'; end if;
  delete from public.push_subs where endpoint = p_endpoint;
  insert into public.push_subs(user_id, endpoint, p256dh, auth) values (u, p_endpoint, p_p256dh, p_auth);
  delete from public.push_subs where user_id = u and id not in (select id from public.push_subs where user_id = u order by created_at desc limit 8);
end $$;
create or replace function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid() $$;
revoke all on function public.push_subscribe(text,text,text), public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text,text,text), public.push_unsubscribe(text) to authenticated;

create table if not exists private.push_keys (id int primary key default 1 check (id = 1), priv jsonb, pub text,
  cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
insert into private.push_keys default values on conflict do nothing;
create table if not exists private.push_sent (kind text not null, ref uuid not null, at timestamptz not null default now(), primary key (kind, ref));
create table if not exists private.push_reminded (task_id uuid not null, student_id uuid not null, at timestamptz not null default now(), primary key (task_id, student_id));
alter table private.push_keys enable row level security;
alter table private.push_sent enable row level security;
alter table private.push_reminded enable row level security;

-- Каждый час с 08:00 до 21:00 по Москве: напоминание тем, у кого срок задания истекает в ближайшие сутки
select cron.unschedule('push-remind') where exists (select 1 from cron.job where jobname = 'push-remind');
select cron.schedule('push-remind', '0 5-18 * * *', $job$
  select net.http_post(url := 'https://upfurxwckioqcsqsqpjn.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select cron_secret from private.push_keys where id = 1)),
    body := '{"op":"remind"}'::jsonb) $job$);
