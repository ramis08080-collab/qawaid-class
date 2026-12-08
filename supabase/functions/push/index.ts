// Уведомления (Web Push) для qawaid-class.
// Ключи сервера создаются здесь при первом обращении и хранятся в private.push_keys — в репозитории и в переписке их нет.
// Вызовы: {op:'key'} — открытый ключ для подписки; {op:'test'} — проверочное уведомление себе;
// {op:'message', id} и {op:'task', id} — учитель оповещает получателей своего сообщения или задания;
// {op:'remind'} — по расписанию (заголовок x-cron): напоминание за сутки до срока задания.
import postgres from 'npm:postgres@3.4.5';
import { newVapid, send } from './webpush.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 20 });
const SITE = 'https://qawaid.darulmaarif.ru/', SUBJECT = 'mailto:qawaid@darulmaarif.ru';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const cut = (s: string, n: number) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;

async function keys() {
  let [k] = await sql`select priv, pub, cron_secret from private.push_keys where id = 1`;
  if (!k.pub) {
    const v = await newVapid();
    await sql`update private.push_keys set priv = ${sql.json(v.priv)}, pub = ${v.pub} where id = 1 and pub is null`;
    [k] = await sql`select priv, pub, cron_secret from private.push_keys where id = 1`;
  }
  return k;
}
async function userId(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const pk = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'), apikey = req.headers.get('apikey') || (pk ? JSON.parse(pk).default : '') || Deno.env.get('SUPABASE_ANON_KEY') || '';
  const r = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', { headers: { Authorization: auth, apikey } });
  if (!r.ok) { await r.body?.cancel(); return null }
  return (await r.json()).id || null;
}
async function deliver(users: string[], payload: Record<string, string>, k: { priv: JsonWebKey; pub: string }) {
  if (!users.length) return { users: 0, sent: 0, gone: 0, failed: 0 };
  const subs = await sql`select id, endpoint, p256dh, auth from public.push_subs where user_id in ${sql(users)}`;
  let sent = 0, gone = 0, failed = 0;
  await Promise.all(subs.map(async s => {
    try {
      const st = await send(s, payload, k, SUBJECT);
      if (st >= 200 && st < 300) { sent++; await sql`update public.push_subs set last_ok = now() where id = ${s.id}` }
      else if (st === 404 || st === 410) { gone++; await sql`delete from public.push_subs where id = ${s.id}` }
      else { failed++; console.log('push status', st, new URL(s.endpoint).host) }
    } catch (e) { failed++; console.log('push error', String(e)) }
  }));
  return { users: users.length, sent, gone, failed };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const b = await req.json().catch(() => ({})), op = b.op, k = await keys();
    if (op === 'key') return json({ key: k.pub });
    if (op === 'remind') {
      if (req.headers.get('x-cron') !== k.cron_secret) return json({ error: 'forbidden' }, 403);
      const rows = await sql`
        select t.id, t.kind, t.title, t.due, r.student_id from public.tasks t
        cross join lateral (select unnest(t.students) as student_id where t.students is not null
          union all select gm.student_id from public.group_members gm where t.students is null and gm.group_id = t.group_id) r
        where t.due > now() and t.due <= now() + interval '24 hours' and t.open_from <= now()
          and not exists (select 1 from public.task_attempts a where a.task_id = t.id and a.student_id = r.student_id and a.finished_at is not null)
          and not exists (select 1 from private.push_reminded p where p.task_id = t.id and p.student_id = r.student_id)`;
      const by: Record<string, { t: typeof rows[number]; u: string[] }> = {}; for (const r of rows) (by[r.id] ||= { t: r, u: [] }).u.push(r.student_id);
      const out = [];
      for (const { t, u } of Object.values(by)) {
        await sql`insert into private.push_reminded ${sql(u.map(s => ({ task_id: t.id, student_id: s })))} on conflict do nothing`;
        out.push(await deliver(u, { title: t.kind === 'exam' ? 'Завтра истекает срок экзамена' : 'Завтра истекает срок задания', body: cut(t.title, 140), url: SITE, tag: 'due-' + t.id }, k));
      }
      return json({ tasks: out.length, out });
    }
    const uid = await userId(req);
    if (!uid) return json({ error: 'Войдите в приложение' }, 401);
    if (op === 'test') return json(await deliver([uid], { title: 'Уведомления включены', body: 'Так будут приходить сообщения учителя и новые задания.', url: SITE, tag: 'test' }, k));
    if (op === 'message' || op === 'task') {
      if (typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.id)) return json({ error: 'id' }, 400);
      let users: string[], payload: Record<string, string>;
      if (op === 'message') {
        const [m] = await sql`select title, body from public.messages where id = ${b.id} and teacher_id = ${uid}`;
        if (!m) return json({ error: 'Не найдено' }, 404);
        users = (await sql`select student_id from public.message_recipients where message_id = ${b.id}`).map(r => r.student_id);
        payload = { title: cut(m.title, 80), body: cut(m.body, 180), url: SITE, tag: 'msg-' + b.id };
      } else {
        const [t] = await sql`select kind, title, due, group_id, students from public.tasks where id = ${b.id} and teacher_id = ${uid}`;
        if (!t) return json({ error: 'Не найдено' }, 404);
        users = t.students ? t.students : (await sql`select student_id from public.group_members where group_id = ${t.group_id}`).map(r => r.student_id);
        const due = new Date(t.due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
        payload = { title: t.kind === 'exam' ? 'Назначен экзамен' : 'Новое задание', body: cut(t.title, 120) + ' · до ' + due, url: SITE, tag: 'task-' + b.id };
      }
      const [first] = await sql`insert into private.push_sent (kind, ref) values (${op}, ${b.id}) on conflict do nothing returning ref`;
      if (!first) return json({ already: true });   // одно сообщение или задание оповещается один раз
      return json(await deliver(users, payload, k));
    }
    return json({ error: 'op' }, 400);
  } catch (e) { console.log('push fail', String(e)); return json({ error: 'Ошибка сервера' }, 500) }
});
