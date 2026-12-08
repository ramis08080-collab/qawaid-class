-- Наху, уровни 1–2 (коды 11–12): порядок «упражнения на 70% → тест», как в сарфе, баляге и «Альфии».
-- Точка возврата: прежняя функция сохранена как private.lesson_submit_bak_20261218.
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.lesson_submit(uuid,text,int,int,int,int,int,boolean)'::regprocedure);
  execute replace(d, 'FUNCTION public.lesson_submit', 'FUNCTION private.lesson_submit_bak_20261218');
  n := replace(d, 'p_kind=''test'' and (p_level between 1 and 4 or p_level = 13 or p_level between 21 and 23) and not p_final', 'p_kind=''test'' and (p_level between 1 and 4 or p_level between 11 and 13 or p_level between 21 and 23) and not p_final');
  if n = d or position('p_level between 11 and 13 or p_level between 21 and 23) and not p_final' in n) = 0 then raise exception 'функция lesson_submit изменилась, правка не применена'; end if;
  execute n;
end $$;
revoke all on function private.lesson_submit_bak_20261218(uuid,text,int,int,int,int,int,boolean) from public, anon, authenticated;
