-- Баляга: коды уровней 21–23. Разрешаем их в lesson_submit и в заданиях; порядок «упражнения на 70% → тест» как в сарфе.
-- Точка возврата: прежняя функция сохранена как private.lesson_submit_bak_20261215.
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.lesson_submit(uuid,text,int,int,int,int,int,boolean)'::regprocedure);
  execute replace(d, 'FUNCTION public.lesson_submit', 'FUNCTION private.lesson_submit_bak_20261215');
  n := replace(d, 'not (p_level between 1 and 4 or p_level between 11 and 13)', 'not (p_level between 1 and 4 or p_level between 11 and 13 or p_level between 21 and 23)');
  n := replace(n, 'p_kind=''test'' and p_level between 1 and 4 and not p_final', 'p_kind=''test'' and (p_level between 1 and 4 or p_level between 21 and 23) and not p_final');
  if n = d or position('p_level between 21 and 23) and not p_final' in n) = 0 then raise exception 'функция lesson_submit изменилась, правка не применена'; end if;
  execute n;
end $$;
revoke all on function private.lesson_submit_bak_20261215(uuid,text,int,int,int,int,int,boolean) from public, anon, authenticated;

alter table public.tasks drop constraint tasks_level_check;
alter table public.tasks add constraint tasks_level_check check ((level between 1 and 4) or (level between 11 and 13) or (level between 21 and 23));
