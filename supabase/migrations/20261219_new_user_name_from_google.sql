-- Имя нового ученика: из «full_name», а если его нет (вход через Google) — из «name». Копия прежней функции: private.handle_new_user_bak_20261219.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into profiles(id, full_name, role)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), nullif(trim(new.raw_user_meta_data->>'name'), ''), ''), 120),
          case when exists (select 1 from profiles) then 'student' else 'teacher' end);
  return new;
end $function$;
