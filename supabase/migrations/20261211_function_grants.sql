-- Функции приложения доступны только вошедшим пользователям (по умолчанию Postgres даёт EXECUTE всем).
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.handle_new_user() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function private.grant_xp(uuid, text, text, int), private.record_answers(uuid, jsonb) from authenticated;
