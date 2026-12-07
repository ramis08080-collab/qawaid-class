-- Политики groups и group_members ссылались друг на друга → «infinite recursion detected in policy».
-- Проверки вынесены в функции security definer (private.in_group / private.owns_group).
drop policy "группы: учитель — свои, ученик — своя" on public.groups;
create policy "группы: учитель — свои, ученик — своя" on public.groups for select
  using (teacher_id = auth.uid() or private.in_group(id));

drop policy "участники: своя запись или группа учителя" on public.group_members;
create policy "участники: своя запись или группа учителя" on public.group_members for select
  using (student_id = auth.uid() or private.owns_group(group_id));

drop policy "учитель удаляет из своей группы" on public.group_members;
create policy "учитель удаляет из своей группы" on public.group_members for delete
  using (private.owns_group(group_id));
