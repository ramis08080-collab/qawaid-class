-- «Альфия» целиком: 625 уроков в одном уровне. Предел номера урока поднят с 400 до 1000
-- в lesson_submit и в заданиях учителя. Точка возврата: private.lesson_submit_bak_20261216.
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.lesson_submit(uuid,text,int,int,int,int,int,boolean)'::regprocedure);
  execute replace(d, 'FUNCTION public.lesson_submit', 'FUNCTION private.lesson_submit_bak_20261216');
  n := replace(d, 'p_lesson not between 1 and 400', 'p_lesson not between 1 and 1000');
  if n = d then raise exception 'функция lesson_submit изменилась, правка не применена'; end if;
  execute n;
end $$;
revoke all on function private.lesson_submit_bak_20261216(uuid,text,int,int,int,int,int,boolean) from public, anon, authenticated;
alter table public.tasks drop constraint tasks_lesson_from_check;
alter table public.tasks add constraint tasks_lesson_from_check check (lesson_from between 1 and 1000);
alter table public.tasks drop constraint tasks_lesson_to_check;
alter table public.tasks add constraint tasks_lesson_to_check check (lesson_to between 1 and 1000);
