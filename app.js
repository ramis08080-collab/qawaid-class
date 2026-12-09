/* Изучение арабского языка (нахв и сарф) — приложение ученика и учителя.
   Движок: как у «Класса арабского» (группы с кодом, очки, рейтинг, панель учителя).
   Содержание уроков — content/*.json (указатель — content/index.json). Если адрес Supabase не задан, работает демо-режим (данные в браузере). */
'use strict';
// Адрес проекта Supabase и его публичный (publishable) ключ. Ключ не секретный: доступ к данным ограничен правилами RLS в базе.
const CFG = { url: 'https://upfurxwckioqcsqsqpjn.supabase.co', key: 'sb_publishable_G5Cq3aNFfcRiofdgsuo6yw_kc4iHM8_',
  vapid: 'BP0ctfyqj6sS5p0GGhtNtEbhE1NS0Dj97XDHWRvQq1cRJ2zh15UZDcIXNUKHaFKR8j_UBzBk6p_Dv-uN26gIYxQ' }   // открытый ключ уведомлений (не секрет);
const DEMO = !CFG.url || new URLSearchParams(location.search).has('demo');   // ?demo — пробный режим: данные только в браузере
/* Коды уровней: сарф — 1–4, нахв — 11–13 (10 + номер), баляга — 21–23 (20 + номер). Этот код хранится в прогрессе и заданиях. */
const COURSES = [
  { id: 'nahw', title: 'Нахв', sub: 'синтаксис', ar: 'النَّحْوُ' },
  { id: 'sarf', title: 'Сарф', sub: 'морфология', ar: 'الصَّرْفُ' },
  { id: 'balagha', title: 'Баляга', sub: 'красноречие', ar: 'البَلَاغَةُ' },
];
const LEVELS = [
  { n: 11, c: 'nahw', num: 1, title: 'Основы синтаксиса', book: '«الآجرومية» Ибн Аджуррума', file: 'content/nahw1.json' },
  { n: 12, c: 'nahw', num: 2, title: 'Средний уровень', book: '«قطر الندى وبل الصدى» Ибн Хишама', file: 'content/nahw2.json' },
  { n: 13, c: 'nahw', num: 3, title: '«Альфия», тома 1–2', book: '«ألفية ابن مالك» с шархом Ибн Усаймина', file: 'content/nahw3.json' },
  { n: 1, c: 'sarf', num: 1, title: 'Основа: правильный глагол', book: '«باكورة التعريف»', file: 'content/level1.json' },
  { n: 2, c: 'sarf', num: 2, title: 'Производные породы и имена', book: '«المفتاح في الصرف» аль-Джурджани', file: 'content/level2.json' },
  { n: 3, c: 'sarf', num: 3, title: 'Слабые глаголы', book: '«مراح الأرواح»', file: 'content/level3.json' },
  { n: 4, c: 'sarf', num: 4, title: 'Итоговый: весь сарф', book: '«شذا العرف» + «لامية الأفعال»', file: 'content/level4.json' },
  { n: 21, c: 'balagha', num: 1, title: 'Вводный курс', book: '«مائة المعاني والبيان» Ибн аш-Шихны', file: 'content/balagha1.json' },
  { n: 22, c: 'balagha', num: 2, title: 'Основной курс', book: '«جواهر البلاغة» Ахмада аль-Хашими', file: 'content/balagha2.json' },
  { n: 23, c: 'balagha', num: 3, title: 'Высший курс', book: '«بغية الإيضاح» ас-Са\'иди по «الإيضاح» аль-Казвини', file: 'content/balagha3.json' },
];
const LV = n => LEVELS.find(L => L.n === n);
const CR = id => COURSES.find(c => c.id === id);
const lvName = n => { const L = LV(n); return L ? `${CR(L.c).title} · уровень ${L.num}` : 'Уровень ' + n };
const VER = 102;

/* ===== утилиты ===== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isAr = s => /[؀-ۿ]/.test(s) && !/[a-zа-яё]/i.test(s);
const arw = s => esc(s).replace(/([؀-؋؍-ۿ][؀-؋؍-ۿً-ْ .…"]*[؀-؋؍-ۿً-ْ])/g, '<span class="ar inl">$1</span>');
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]] } return a };
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) };
const GOALS = [10, 15, 20, 30];
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3200) };
const fail = e => { console.error(e); toast(e?.message || 'Ошибка. Попробуйте ещё раз') };
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c) };

/* ===== оформление: тема и светлый/тёмный режим (хранится в браузере) ===== */
const THEMES = [['indigo', 'Индиго', '#2f2a9e', '#ffbf2e'], ['emerald', 'Изумруд', '#0f6e56', '#e8b84a'], ['sand', 'Песок', '#993c1d', '#f2c14e'], ['sea', 'Синева', '#185fa5', '#ffbf2e'], ['garnet', 'Гранат', '#8e2a4b', '#f0b84a'], ['night', 'Ночь и золото', '#1f2433', '#e3b94a']];
const TMODES = [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']];
const TH = (() => { let t = 'indigo', m = 'auto'; try { t = localStorage.getItem('theme') || t; m = localStorage.getItem('theme_mode') || m } catch (e) { } if (!THEMES.some(x => x[0] === t)) t = 'indigo'; if (!TMODES.some(x => x[0] === m)) m = 'auto'; return { t, m } })();
function applyTheme(t, m) {
  TH.t = t; TH.m = m; const e = document.documentElement;
  if (t === 'indigo') delete e.dataset.theme; else e.dataset.theme = t;
  if (m === 'auto') delete e.dataset.mode; else e.dataset.mode = m;
  try { localStorage.setItem('theme', t); localStorage.setItem('theme_mode', m) } catch (x) { }
  const mt = document.querySelector('meta[name=theme-color]'); if (mt && document.body) mt.content = getComputedStyle(document.body).backgroundColor;
}
applyTheme(TH.t, TH.m);
function themeHtml() {
  return `<div class="thp" role="dialog" aria-modal="true" aria-label="Настройки"><h3 style="margin:0 0 6px">Настройки</h3>
   <div class="mut small">Цвет</div><div class="thg">${THEMES.map(([k, n, a, s2]) => `<button type="button" data-th="${k}" class="${TH.t === k ? 'on' : ''}" aria-pressed="${TH.t === k}"><i style="background:linear-gradient(135deg,${a} 0 60%,${s2} 60% 100%)"></i><span>${n}</span></button>`).join('')}</div>
   <div class="mut small">Режим</div><div class="thm">${TMODES.map(([k, n]) => `<button type="button" class="chip ${TH.m === k ? 'on' : ''}" data-thm="${k}" aria-pressed="${TH.m === k}">${n}</button>`).join('')}</div>
   ${D.me ? `<div class="mut small">Имя</div><form class="row" id="f-name" style="margin:8px 0 16px;gap:8px"><input type="text" id="nm" required value="${esc(D.me.full_name)}" style="flex:1;min-width:0" aria-label="Имя и фамилия"><button class="btn alt sm">Сохранить</button></form>${D.group && !isT() ? `<p class="mut small" style="margin:-6px 0 14px">Группа: <b>${esc(D.group.name)}</b> · ${esc(D.user?.email || '')}</p>` : ''}` : ''}
   ${D.me && !DEMO ? `<div class="mut small">Уведомления</div>${PUSH_OK ? `<div class="row" style="margin:8px 0 6px;gap:8px;align-items:center"><span style="flex:1">${D.push ? 'Включены на этом устройстве' : 'Выключены на этом устройстве'}</span><button type="button" class="btn alt sm" data-push="${D.push ? 'off' : 'on'}">${D.push ? 'Выключить' : 'Включить'}</button></div><p class="mut small" style="margin:0 0 14px">${isT() ? 'Учителю придёт только пробное уведомление — для проверки.' : 'Сообщения учителя, новые задания и напоминание за день до срока.'}</p>` : `<p class="mut small" style="margin:8px 0 14px">${IOS ? 'На iPhone и iPad уведомления работают, если добавить сайт на экран «Домой»: откройте его в Safari, нажмите «Поделиться» → «На экран „Домой“», запустите с экрана и включите уведомления здесь.' : 'Этот браузер не поддерживает уведомления.'}</p>`}` : ''}
   <button type="button" class="btn" data-thx style="width:100%">Готово</button></div>`;
}
function openTheme() { let ov = document.querySelector('.thov'); if (!ov) { ov = document.createElement('div'); ov.className = 'thov'; document.body.appendChild(ov) } ov.innerHTML = themeHtml() }
function closeTheme() { document.querySelector('.thov')?.remove(); $('thbtn')?.focus() }

/* ===== уведомления (Web Push) ===== */
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PUSH_OK = !DEMO && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if (PUSH_OK) navigator.serviceWorker.register('sw.js').catch(() => { });
const u8 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const pushSub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
async function pushOn() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Уведомления запрещены в настройках браузера. Разрешите их для этого сайта и попробуйте снова.');
  const r = await navigator.serviceWorker.ready, s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(CFG.vapid) });
  await API.pushSave(s.toJSON()); D.push = true; await API.pushTest();
}
async function pushOff() { const s = await pushSub(); if (s) { await API.pushDrop(s.endpoint); await s.unsubscribe() } D.push = false }
// после входа: если на этом устройстве уведомления уже разрешены, привязать подписку к вошедшему пользователю
async function pushSync() { D.push = false; if (!PUSH_OK || Notification.permission !== 'granted') return; const s = await pushSub(); if (s) { await API.pushSave(s.toJSON()); D.push = true } }

/* ===== данные ===== */
const D = { user: null, me: null, group: null, prog: [], srs: { due: [], dueN: 0, total: 0 }, plan: null, dailyDone: false, tasks: [], inbox: [], sent: [], content: {}, idx: {}, groups: [], members: [], mprog: [], board: [] };
const U = { tab: 'home', auth: 'login', authErr: /error_description=/.test(location.hash + location.search) ? 'Не удалось войти через Google. Попробуйте ещё раз.' : '', recover: location.hash.includes('type=recovery'), course: null, level: null, lesson: null, grp: null, edit: null, period: 'week', plevel: 11, sec: 'all' };

/* ===== сервер: Supabase или демо ===== */
const API = DEMO ? demoApi() : sbApi();
function sbApi() {
  const sb = supabase.createClient(CFG.url, CFG.key);
  const ok = r => { if (r.error) throw r.error; return r.data };
  const all = async mk => { let out = []; for (let i = 0; i < 20; i++) { const page = ok(await mk().range(i * 1000, i * 1000 + 999)); out = out.concat(page); if (page.length < 1000) break } return out };   // ответ сервера ограничен 1000 строк
  return {
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user || null },
    async signUp(name, email, pass) { const d = ok(await sb.auth.signUp({ email, password: pass, options: { data: { full_name: name }, emailRedirectTo: location.origin + location.pathname } })); if (!d.session) throw new Error('Мы отправили письмо на ' + email + '. Откройте его, подтвердите почту и войдите.') },
    async signIn(email, pass) { ok(await sb.auth.signInWithPassword({ email, password: pass })) },
    async providers() { try { return (await (await fetch(CFG.url + '/auth/v1/settings', { headers: { apikey: CFG.key } })).json()).external || {} } catch (e) { return {} } },   // какие способы входа включены в Supabase
    async signInGoogle() { ok(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } })) },
    async signOut() { await sb.auth.signOut() },
    async pushSave(s) { ok(await sb.rpc('push_subscribe', { p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth })) },
    async pushDrop(ep) { ok(await sb.rpc('push_unsubscribe', { p_endpoint: ep })) },
    async pushTest() { const r = await sb.functions.invoke('push', { body: { op: 'test' } }); if (r.error) throw new Error('Не удалось отправить пробное уведомление'); return r.data },
    async notify(op, id) { try { await sb.functions.invoke('push', { body: { op, id } }) } catch (e) { } },   // оповещение учеников; ошибка не мешает основному действию
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })) },
    async setPassword(pass) { ok(await sb.auth.updateUser({ password: pass })) },
    onRecovery(cb) { sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') cb() }) },
    async me(uid) { return ok(await sb.from('profiles').select('*').eq('id', uid).single()) },
    async setName(n) { ok(await sb.rpc('set_my_name', { p_name: n })) },
    async myGroup(uid) { const m = ok(await sb.from('group_members').select('group_id,groups(*)').eq('student_id', uid).maybeSingle()); return m?.groups || null },
    async join(code) { ok(await sb.rpc('join_group', { code })) },
    async progress(uid) { return ok(await sb.from('lesson_progress').select('*').eq('student_id', uid)) },
    async start(key) { return ok(await sb.rpc('quiz_start', { p_key: key })) },
    async submit(tok, kind, level, lesson, n, k, pass, fin) { return ok(await sb.rpc('lesson_submit', { p_token: tok, p_kind: kind, p_level: level, p_lesson: lesson, p_n: n, p_ok: k, p_pass_pct: pass, p_final: !!fin })) },
    async board(period, g) { return ok(await sb.rpc('group_board', { p_period: period, p_group: g || null })) },
    async groups(uid) { return ok(await sb.from('groups').select('*').eq('teacher_id', uid).is('archived_at', null).order('created_at')) },
    async createGroup(name, uid, gender) { return ok(await sb.from('groups').insert({ name, teacher_id: uid, gender: gender || null }).select().single()) },
    async members(g) {
      const m = ok(await sb.from('group_members').select('student_id,joined_at,profiles(id,full_name,xp,streak,last_active)').eq('group_id', g));
      const ids = m.map(x => x.student_id);
      const p = ids.length ? await all(() => sb.from('lesson_progress').select('*').in('student_id', ids).order('student_id').order('level').order('lesson')) : [];
      const dl = ids.length ? ok(await sb.from('daily_log').select('student_id').in('student_id', ids).eq('day', today())) : [];
      return { members: m.map(x => ({ ...x.profiles, joined_at: x.joined_at, daily_today: dl.some(y => y.student_id === x.student_id) })), prog: p };
    },
    async removeMember(g, sid) { ok(await sb.from('group_members').delete().eq('group_id', g).eq('student_id', sid)) },
    // повторение: с сервера берутся только вопросы, у которых подошёл срок, и счётчики — не весь список
    async srs(uid) {
      const d = today(), q = () => sb.from('question_progress');
      const due = ok(await q().select('qid,lapses,due').eq('student_id', uid).lte('due', d).order('lapses', { ascending: false }).order('due').limit(100));
      const c1 = await q().select('qid', { count: 'exact', head: true }).eq('student_id', uid).lte('due', d), c2 = await q().select('qid', { count: 'exact', head: true }).eq('student_id', uid);
      return { due, dueN: c1.count || 0, total: c2.count || 0 };
    },
    async seen(uid, ids) { return ok(await sb.from('question_progress').select('qid').eq('student_id', uid).in('qid', ids)).map(r => r.qid) },
    async dailyDone(uid) { return ok(await sb.from('daily_log').select('day').eq('student_id', uid).eq('day', today())).length > 0 },
    async record(items) { ok(await sb.rpc('record_answers', { p_items: items })) },
    async setGoal(g) { ok(await sb.rpc('set_daily_goal', { p_goal: g })) },
    async daily(tok, items) { return ok(await sb.rpc('daily_submit', { p_token: tok, p_items: items })) },
    async quick(tok, items) { return ok(await sb.rpc('quick_submit', { p_token: tok, p_items: items })) },
    async setStudentName(sid, n) { ok(await sb.rpc('teacher_set_name', { p_student: sid, p_name: n })) },
    async moveStudent(sid, g) { ok(await sb.rpc('move_student', { p_student: sid, p_group: g })) },
    async tasks(g) { const t = ok(await sb.from('tasks').select('*, task_attempts(student_id,ok,n,finished_at,late)').eq('group_id', g).order('created_at', { ascending: false })); return t.map(x => ({ ...x, attempts: x.task_attempts || [] })) },
    async myTasks(uid) { const t = ok(await sb.from('tasks').select('*, task_attempts(student_id,ok,n,finished_at,late)').order('due')); return t.map(x => ({ ...x, mine: (x.task_attempts || []).find(a => a.student_id === uid) || null })) },
    async createTask(t) { const r = ok(await sb.from('tasks').insert(t).select('id').single()); await this.notify('task', r.id) },
    async deleteTask(id) { ok(await sb.from('tasks').delete().eq('id', id)) },
    async taskStart(id) { return ok(await sb.rpc('task_start', { p_task: id })) },
    async taskSubmit(id, n, k) { return ok(await sb.rpc('task_submit', { p_task: id, p_n: n, p_ok: k })) },
    async sendMessage(kind, target, title, body) { const id = ok(await sb.rpc('send_message', { p_kind: kind, p_target: target, p_title: title, p_body: body })); await this.notify('message', id) },
    async sent() { const m = ok(await sb.from('messages').select('*, message_recipients(read_at)').order('created_at', { ascending: false })); return m.map(x => ({ ...x, total: x.message_recipients.length, read: x.message_recipients.filter(r => r.read_at).length })) },
    async deleteMessage(id) { ok(await sb.from('messages').delete().eq('id', id)) },
    async inbox(uid) { const r = ok(await sb.from('message_recipients').select('read_at, messages(id,title,body,created_at)').eq('student_id', uid)); return r.map(x => ({ ...x.messages, read: !!x.read_at })).sort((a, b) => a.created_at < b.created_at ? 1 : -1) },
    async markRead() { ok(await sb.rpc('mark_messages_read')) },
  };
}
function demoApi() {
  const K = 'sarf_demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || null } catch (e) { return null } };
  let S = load() || { users: [], groups: [], members: [], prog: [], xp: [], sessions: [], cur: null };
  S.srs = S.srs || []; S.daily = S.daily || []; S.tasks = S.tasks || []; S.att = S.att || []; S.msgs = S.msgs || []; S.rcpt = S.rcpt || [];
  const save = () => localStorage.setItem(K, JSON.stringify(S));
  const uid = () => { if (!S.cur) throw new Error('Нужно войти'); return S.cur };
  const prof = id => S.users.find(u => u.id === id);
  const rid = () => Math.random().toString(36).slice(2, 10);
  const grant = (u, src, ref, amt) => {
    if (amt <= 0) return; const d = today(), p = prof(u);
    S.xp.push({ student_id: u, day: d, source: src, ref, amount: amt });
    const y = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
    p.streak = p.last_active === d ? p.streak : p.last_active === y ? p.streak + 1 : 1; p.last_active = d; p.xp += amt;
  };
  const pub = p => p && ({ id: p.id, full_name: p.full_name, role: p.role, xp: p.xp, streak: p.streak, last_active: p.last_active, daily_goal: p.daily_goal || 15 });
  const stage = iv => iv < 3 ? 1 : iv < 7 ? 2 : iv < 14 ? 3 : iv < 30 ? 4 : 5;
  const record = (u, items) => { const d = today();
    for (const it of items) { if (!/^[1-4]\.\d{1,2}\.\d{1,3}$/.test(it.id)) continue;
      let r = S.srs.find(x => x.student_id === u && x.qid === it.id);
      if (!r) { const iv = it.ok ? 3 : 1; S.srs.push({ student_id: u, qid: it.id, ivl: iv, stage: stage(iv), due: addDays(d, iv), lapses: it.ok ? 0 : 1 }) }
      else if (it.ok) { if (r.due > d) continue; r.ivl = Math.min(180, r.ivl * 2); r.due = addDays(d, r.ivl); r.stage = stage(r.ivl) }
      else { r.ivl = Math.max(1, Math.floor(r.ivl / 4)); r.due = addDays(d, 1); r.lapses++; r.stage = stage(r.ivl) } } };
  return {
    async session() { return S.cur ? { id: S.cur, email: prof(S.cur)?.email } : null },
    async signUp(name, email, pass) {
      if (S.users.some(u => u.email === email)) throw new Error('Эта почта уже зарегистрирована');
      const u = { id: rid(), email, pass, full_name: name, role: S.users.length ? 'student' : 'teacher', xp: 0, streak: 0, last_active: null };
      S.users.push(u); S.cur = u.id; save();
    },
    async signIn(email, pass) { const u = S.users.find(u => u.email === email && u.pass === pass); if (!u) throw new Error('Неверная почта или пароль'); S.cur = u.id; save() },
    async signOut() { S.cur = null; save() },
    async resetPassword() { throw new Error('В пробном режиме восстановление пароля недоступно') },
    async providers() { return {} }, async signInGoogle() { throw new Error('В пробном режиме вход через Google недоступен') }, async pushSave() { }, async pushDrop() { }, async pushTest() { }, async notify() { },
    async setPassword() { throw new Error('В пробном режиме недоступно') },
    onRecovery() { },
    async me(id) { return pub(prof(id)) },
    async setName(n) { prof(uid()).full_name = n.trim(); save() },
    async myGroup(id) { const m = S.members.find(m => m.student_id === id); return m ? S.groups.find(g => g.id === m.group_id) : null },
    async join(code) {
      const g = S.groups.find(g => g.invite_code === code.trim().toUpperCase()); if (!g) throw new Error('Группа с таким кодом не найдена');
      S.members = S.members.filter(m => m.student_id !== uid()); S.members.push({ group_id: g.id, student_id: uid(), joined_at: new Date().toISOString() }); save();
    },
    async progress(id) { return S.prog.filter(p => p.student_id === id) },
    async start(key) { const t = rid(); S.sessions.push({ id: t, key, at: Date.now(), student_id: uid() }); save(); return t },
    async submit(tok, kind, level, lesson, n, k, pass, fin) {
      const u = uid(), ref = level + '.' + lesson, s = S.sessions.find(x => x.id === tok && x.student_id === u && !x.used && x.key === kind + ':' + ref);
      if (!s) throw new Error('Сессия устарела. Начните заново'); s.used = true;
      if ((Date.now() - s.at) / 1000 < n * 1.5) { save(); throw new Error('Слишком быстро — ответы не засчитаны') }
      const sc = Math.round(k * 100 / n);
      let r = S.prog.find(p => p.student_id === u && p.level === level && p.lesson === lesson);
      if (kind === 'test' && (level <= 4 || (level >= 11 && level <= 13) || level >= 21) && !fin && !r?.passed && (r?.practice_best || 0) < 70) throw new Error('Сначала пройдите упражнения этого урока на 70%');
      if (!r) { r = { student_id: u, level, lesson, best: 0, passed: false, attempts: 0, practiced: 0, practice_best: 0 }; S.prog.push(r) }
      const was = r.passed; let got = 0;
      if (kind === 'practice') { r.practiced += k; r.practice_best = Math.max(r.practice_best || 0, sc); const done = S.xp.filter(x => x.student_id === u && x.day === today() && x.source === 'practice' && x.ref === ref).reduce((a, x) => a + x.amount, 0); got = Math.min(k, Math.max(0, 30 - done)); grant(u, 'practice', ref, got) }
      else {
        r.best = Math.max(r.best, sc); r.attempts++; r.passed = r.passed || sc >= pass;
        if (!S.xp.some(x => x.student_id === u && x.day === today() && x.source === 'test' && x.ref === ref)) { got = k * 2; grant(u, 'test', ref, got) }
        if (r.passed && !was) { grant(u, 'pass', ref, 50); got += 50 }
      }
      r.updated_at = new Date().toISOString(); save();
      return { progress: r, score: sc, xp: got, first_pass: r.passed && !was };
    },
    async board(period, g) {
      const u = uid(); g = g || S.members.find(m => m.student_id === u)?.group_id; if (!g) return [];
      const d = today(), mon = (() => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10) })();
      return S.members.filter(m => m.group_id === g).map(m => { const p = prof(m.student_id);
        const xp = period === 'all' ? p.xp : S.xp.filter(x => x.student_id === p.id && x.day >= (period === 'day' ? d : mon)).reduce((a, x) => a + x.amount, 0);
        return { id: p.id, full_name: p.full_name, xp, passed: S.prog.filter(r => r.student_id === p.id && r.passed).length } });
    },
    async groups(id) { return S.groups.filter(g => g.teacher_id === id) },
    async createGroup(name, id, gender) { const g = { id: rid(), name, gender: gender || null, teacher_id: id, invite_code: rid().slice(0, 6).toUpperCase(), level: 1, created_at: new Date().toISOString() }; S.groups.push(g); save(); return g },
    async members(g) { const m = S.members.filter(x => x.group_id === g); return { members: m.map(x => ({ ...pub(prof(x.student_id)), joined_at: x.joined_at, daily_today: S.daily.some(y => y.student_id === x.student_id && y.day === today()) })), prog: S.prog.filter(p => m.some(x => x.student_id === p.student_id)) } },
    async removeMember(g, sid) { S.members = S.members.filter(m => !(m.group_id === g && m.student_id === sid)); save() },
    async srs(id) { const d = today(), a = S.srs.filter(r => r.student_id === id), due = a.filter(r => r.due <= d).sort((x, y) => y.lapses - x.lapses || (x.due < y.due ? -1 : 1)); return { due: due.slice(0, 100), dueN: due.length, total: a.length } },
    async seen(id, ids) { return S.srs.filter(r => r.student_id === id && ids.includes(r.qid)).map(r => r.qid) },
    async dailyDone(id) { return S.daily.some(x => x.student_id === id && x.day === today()) },
    async record(items) { record(uid(), items); save() },
    async setGoal(g) { if (!GOALS.includes(g)) throw new Error('Недопустимые данные'); prof(uid()).daily_goal = g; save() },
    async quick(tok, items) {
      const u = uid(), s = S.sessions.find(x => x.id === tok && x.student_id === u && !x.used && x.key === 'quick');
      if (!s) throw new Error('Сессия устарела. Начните заново'); s.used = true;
      if ((Date.now() - s.at) / 1000 < items.length * 1.5) { save(); throw new Error('Слишком быстро — ответы не засчитаны') }
      record(u, items); const d = today(), k = items.filter(i => i.ok).length, had = S.xp.filter(x => x.student_id === u && x.day === d && x.source === 'quick').reduce((a, x) => a + x.amount, 0), got = Math.min(k, Math.max(0, 10 - had));
      grant(u, 'quick', d, got); save(); return { xp: got };
    },
    async daily(tok, items) {
      const u = uid(), s = S.sessions.find(x => x.id === tok && x.student_id === u && !x.used && x.key === 'daily');
      if (!s) throw new Error('Сессия устарела. Начните заново'); s.used = true;
      if ((Date.now() - s.at) / 1000 < items.length * 1.5) { save(); throw new Error('Слишком быстро — ответы не засчитаны') }
      record(u, items); const d = today(); let got = 0, first = false;
      if (!S.daily.some(x => x.student_id === u && x.day === d)) { S.daily.push({ student_id: u, day: d, goal: prof(u).daily_goal || 15, n: items.length, ok: items.filter(i => i.ok).length }); first = true; got = 50; grant(u, 'norm', d, 50) }
      save(); return { xp: got, first };
    },
    async setStudentName(sid, n) { if (n.trim().length < 2) throw new Error('Введите имя и фамилию'); prof(sid).full_name = n.trim(); save() },
    async moveStudent(sid, g) { const m = S.members.find(x => x.student_id === sid); if (m) { m.group_id = g; m.joined_at = new Date().toISOString() } save() },
    async tasks(g) { return S.tasks.filter(t => t.group_id === g).map(t => ({ ...t, attempts: S.att.filter(a => a.task_id === t.id) })).reverse() },
    async myTasks(id) { const g = S.members.find(m => m.student_id === id)?.group_id; return S.tasks.filter(t => t.group_id === g && (!t.students || t.students.includes(id))).map(t => ({ ...t, mine: S.att.find(a => a.task_id === t.id && a.student_id === id) || null })).sort((a, b) => a.due < b.due ? -1 : 1) },
    async createTask(t) { if (t.open_from > t.due) throw new Error('Проверьте даты'); S.tasks.push({ ...t, id: rid(), created_at: new Date().toISOString() }); save() },
    async deleteTask(id) { S.tasks = S.tasks.filter(t => t.id !== id); S.att = S.att.filter(a => a.task_id !== id); save() },
    async taskStart(id) {
      const u = uid(), t = S.tasks.find(x => x.id === id), d = new Date().toISOString(); if (!t) throw new Error('Задание не найдено');
      if (d < t.open_from) throw new Error('Задание ещё не открыто'); if (t.kind === 'exam' && d > t.due) throw new Error('Срок экзамена прошёл');
      if (S.att.some(a => a.task_id === id && a.student_id === u)) throw new Error('Попытка уже использована');
      const a = { task_id: id, student_id: u, started_at: new Date().toISOString(), finished_at: null, n: null, ok: null, late: d > t.due }; S.att.push(a); save(); return a.started_at;
    },
    async taskSubmit(id, n, k) {
      const u = uid(), t = S.tasks.find(x => x.id === id), a = S.att.find(x => x.task_id === id && x.student_id === u);
      if (!t || !a) throw new Error('Задание не найдено'); if (a.finished_at) throw new Error('Попытка уже использована');
      const secs = (Date.now() - new Date(a.started_at)) / 1000; if (n > 0 && secs < n * 1.5) k = 0;
      if (t.kind === 'exam' && secs > t.minutes * 60 + 60) throw new Error('Время экзамена вышло');
      a.finished_at = new Date().toISOString(); a.n = t.n; a.ok = k; let got = 0;
      if (t.kind === 'hw') { got = k * 3 + (k === t.n ? 20 : 0); grant(u, 'hw', id, got) }
      save(); return { xp: got, ok: k, n: t.n };
    },
    async sendMessage(kind, target, title, body) {
      const u = uid(); if (!title.trim() || !body.trim()) throw new Error('Проверьте заголовок и текст');
      const gs = S.groups.filter(g => g.teacher_id === u), to = S.members.filter(m => { const g = gs.find(x => x.id === m.group_id); return g && (kind === 'all' || (kind === 'class' && g.gender === target) || (kind === 'group' && g.id === target) || (kind === 'student' && m.student_id === target)) });
      if (!to.length) throw new Error('Нет получателей');
      const label = kind === 'all' ? 'Всем ученикам' : kind === 'class' ? (target === 'm' ? 'Мужской класс' : 'Женский класс') : kind === 'group' ? 'Группа: ' + gs.find(g => g.id === target)?.name : prof(target)?.full_name;
      const m = { id: rid(), teacher_id: u, title: title.trim().slice(0, 120), body: body.trim().slice(0, 4000), target: label, created_at: new Date().toISOString() };
      S.msgs.push(m); to.forEach(x => S.rcpt.push({ message_id: m.id, student_id: x.student_id, read_at: null })); save();
    },
    async sent() { return S.msgs.filter(m => m.teacher_id === uid()).map(m => { const r = S.rcpt.filter(x => x.message_id === m.id); return { ...m, total: r.length, read: r.filter(x => x.read_at).length } }).reverse() },
    async deleteMessage(id) { S.msgs = S.msgs.filter(m => m.id !== id); S.rcpt = S.rcpt.filter(r => r.message_id !== id); save() },
    async inbox(id) { return S.rcpt.filter(r => r.student_id === id).map(r => ({ ...S.msgs.find(m => m.id === r.message_id), read: !!r.read_at })).filter(m => m.id).reverse() },
    async markRead() { S.rcpt.forEach(r => { if (r.student_id === uid() && !r.read_at) r.read_at = new Date().toISOString() }); save() },
  };
}

let QIDX = null;
/* ===== загрузка ===== */
const isT = () => D.me?.role === 'teacher';
async function loadLevel(n) {
  if (D.content[n]) return D.content[n];
  const L = LEVELS.find(l => l.n === n); if (!L?.file) return null;
  const r = await fetch(L.file + '?v=' + VER); if (!r.ok) throw new Error('Не удалось загрузить уровень'); D.content[n] = await r.json(); QIDX = null; return D.content[n];
}
async function boot() {
  try {
    D.user = await API.session();
    if (!D.user) { render(); return }
    D.me = await API.me(D.user.id); pushSync().catch(() => { });
    if (!D.idx[1]) D.idx = await (await fetch('content/index.json?v=' + VER)).json();
    if (isT()) { D.groups = await API.groups(D.me.id); if (!U.grp && D.groups[0]) U.grp = D.groups[0].id; if (U.grp) { await loadMembers(); D.tasks = await API.tasks(U.grp) } D.sent = await API.sent(); if (!['groups', 'progress', 'exam', 'lessons', 'tasks', 'messages'].includes(U.tab)) U.tab = 'groups' }
    else { D.group = await API.myGroup(D.me.id); D.prog = await API.progress(D.me.id); await Promise.all([...new Set(D.prog.map(p => p.level))].map(loadLevel)); await refreshSrs(); D.dailyDone = await API.dailyDone(D.me.id); D.tasks = await API.myTasks(D.me.id); D.inbox = await API.inbox(D.me.id); if (D.group) D.board = await API.board(U.period) }
    $('me').textContent = D.me.full_name + (isT() ? ' · учитель' : ''); $('logout').hidden = false; bell();
    render();
  } catch (e) { fail(e); $('app').innerHTML = '<div class="loading">Не удалось загрузить данные. Обновите страницу.</div>' }
}
function bell() { const b = $('bell'), n = D.inbox.filter(m => !m.read).length; b.hidden = !D.me || isT(); b.innerHTML = '🔔' + (n ? `<b class="cnt">${n}</b>` : '') }
async function loadMembers() { const r = await API.members(U.grp); D.members = r.members; D.mprog = r.prog }

/* ===== прогресс ===== */
const pr = (lv, n) => D.prog.find(p => p.level === lv && p.lesson === n);
const lastN = lv => D.idx[lv]?.lessons.length || 0;
const prevLv = lv => { const L = LV(lv); return LEVELS.find(x => x.c === L.c && x.num === L.num - 1) };
const opened = (lv, n) => isT() || (n === 1 ? (!prevLv(lv) || !!pr(prevLv(lv).n, lastN(prevLv(lv).n))?.passed) : !!pr(lv, n - 1)?.passed);
const lvDone = lv => D.prog.filter(p => p.level === lv && p.passed).length;
function nextLesson(c) { for (const L of LEVELS.filter(L => L.c === c)) { const l = (D.idx[L.n]?.lessons || []).find(l => !pr(L.n, l.n)?.passed && opened(L.n, l.n)); if (l) return { lv: L.n, ...l } } return null }
function curLevel(c) { const nx = nextLesson(c); return nx ? nx.lv : LEVELS.filter(L => L.c === c).pop().n }
const lastCourse = () => { const p = D.prog.slice().sort((a, b) => (a.updated_at || '') < (b.updated_at || '') ? 1 : -1)[0]; return p ? LV(p.level)?.c : null };

/* ===== повторение дня ===== */
function qIndex() { if (!QIDX) { QIDX = new Map(); for (const L of LEVELS) for (const l of (D.content[L.n]?.lessons || [])) for (const q of l.questions) QIDX.set(q.id, q) } return QIDX }
function learned() { let c = []; for (const p of D.prog) if (p.passed || p.practiced) { const l = D.content[p.level]?.lessons.find(x => x.n === p.lesson); if (l && !l.review) c = c.concat(l.questions) } return c }
function termOfDay() { let t = []; for (const p of D.prog) if (p.passed || p.practiced) { const l = D.content[p.level]?.lessons.find(x => x.n === p.lesson); if (l?.terms) t = t.concat(l.terms) } return t.length ? t[Math.floor(Date.now() / 864e5) % t.length] : null }
async function refreshSrs() {
  D.srs = await API.srs(D.me.id);
  const goal = D.me.daily_goal || 15, idx = qIndex();
  let list = D.srs.due.filter(r => idx.has(r.qid)).slice(0, goal).map(r => idx.get(r.qid));
  if (list.length < goal) {
    let cand = []; for (const p of D.prog) if (p.passed || p.practiced) { const l = D.content[p.level]?.lessons.find(x => x.n === p.lesson); if (l && !l.review) cand = cand.concat(l.questions) }
    cand = shuf(cand).slice(0, 120); const seen = new Set(cand.length ? await API.seen(D.me.id, cand.map(q => q.id)) : []);
    list = list.concat(cand.filter(q => !seen.has(q.id))).slice(0, goal);
  }
  D.plan = { goal, due: D.srs.dueN, list };
  D.pool = learned();
}
const dailyPlan = () => D.plan || { goal: D.me.daily_goal || 15, due: 0, list: [] };
function dailyCard() {
  const pl = dailyPlan(), g = pl.goal, C = 2 * Math.PI * 34, done = D.dailyDone ? 1 : 0;
  const head = `<div class="row" style="justify-content:space-between"><span class="tag">Норма · ${plural(g, 'вопрос', 'вопроса', 'вопросов')} в день</span><button class="chip" data-act="goal" style="min-height:32px;padding:4px 12px;font-size:13px">Изменить норму</button></div>
    ${U.goalEdit ? `<div class="row" style="margin-top:10px">${GOALS.map(x => `<button class="chip ${x === g ? 'on' : ''}" data-goal="${x}">${x}</button>`).join('')}</div>` : ''}`;
  const info = `<p class="mut small" style="margin:10px 0 0">Всего в повторении: <b>${D.srs.total}</b> · к повторению сегодня: <b>${pl.due}</b></p>`;
  if (pl.list.length < 3) return `<div class="card">${head}<h3 style="margin-top:12px">Повторение дня</h3><p class="mut small">Пройдите упражнения первого урока — и здесь появится ежедневное повторение.</p></div>`;
  return `<div class="card">${head}
    <div style="display:flex;gap:16px;align-items:center;margin-top:14px"><div class="ring"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="34" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="42" cy="42" r="34" fill="none" stroke="var(--ok)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C * done} ${C}"/></svg><b>${done ? g : 0}/${g}</b></div>
     <div><h3 style="margin:0">${done ? 'Норма на сегодня выполнена' : `Сегодня: ${plural(pl.list.length, 'вопрос', 'вопроса', 'вопросов')} на повторение`}</h3><p class="mut small" style="margin:4px 0 0">${done ? 'Можно повторить ещё — очки за норму уже начислены.' : 'Сначала те, где были ошибки и подошёл срок. За норму — +50 очков.'}</p></div></div>
    <button class="btn ${done ? 'alt' : ''}" data-daily="1" style="width:100%;margin-top:14px">${done ? 'Повторить ещё' : 'Начать'}</button>${info}</div>`;
}

/* ===== экраны ===== */
const NAV = { st: [['home', 'Главная'], ['lessons', 'Уроки'], ['tasks', 'Задания'], ['stats', 'Прогресс']], te: [['groups', 'Группа'], ['tasks', 'Задания'], ['progress', 'Статистика'], ['exam', 'Экзамен'], ['messages', 'Сообщения'], ['lessons', 'Уроки']] };
function nav() { $('nav').classList.toggle('many', isT()); $('nav').innerHTML = NAV[isT() ? 'te' : 'st'].map(([k, t]) => `<button data-tab="${k}" class="${U.tab === k ? 'on' : ''}">${t}</button>`).join('') }
function render() {
  $('demo').hidden = !DEMO;
  if (U.recover) { $('nav').innerHTML = ''; $('app').innerHTML = newPassView(); return }
  if (!D.user) { $('nav').innerHTML = ''; $('me').textContent = ''; $('logout').hidden = true; $('bell').hidden = true; $('app').innerHTML = authView(); return }
  if (!D.me) { $('app').innerHTML = '<div class="loading">Загрузка…</div>'; return }
  if ((D.me.full_name || '').trim().length < 2) { $('nav').innerHTML = ''; $('app').innerHTML = nameView(); return }
  if (!isT() && !D.group) { $('nav').innerHTML = ''; $('app').innerHTML = joinView(); return }
  nav(); document.body.classList.toggle('wide', isT() && U.tab === 'progress');
  $('app').innerHTML = (U.lesson ? lessonView() : (V[U.tab] || V.home)());
  window.scrollTo(0, 0);
}
function authView() {
  const reg = U.auth === 'reg', cover = `<div class="cover"><div class="ar big">النَّحْوُ وَالصَّرْفُ</div><p>Изучение арабского языка: нахв (синтаксис) и сарф (морфология)</p></div>`;
  if (U.auth === 'forgot') return `<div class="auth">${cover}<form class="form card" id="f-forgot"><h3>Восстановление пароля</h3><p class="mut" style="margin:0">Укажите почту, с которой вы регистрировались. Мы пришлём ссылку для нового пароля.</p>
   <div><label for="a-email">Почта</label><input type="email" id="a-email" required autocomplete="email"></div><div class="err">${esc(U.authErr)}</div><button class="btn" type="submit">Прислать ссылку</button></form>
   <p style="text-align:center"><button class="chip" data-auth="login">← Ко входу</button></p></div>`;
  return `<div class="auth">${cover}
  <div class="row" style="margin-bottom:12px"><button class="chip ${reg ? '' : 'on'}" data-auth="login">Вход</button><button class="chip ${reg ? 'on' : ''}" data-auth="reg">Регистрация</button></div>
  <form class="form card" id="f-auth">
   ${reg ? '<div><label for="a-name">Имя и фамилия</label><input type="text" id="a-name" required autocomplete="name"></div>' : ''}
   <div><label for="a-email">Почта</label><input type="email" id="a-email" required autocomplete="email"></div>
   <div><label for="a-pass">Пароль${reg ? ' (не меньше 6 символов)' : ''}</label><input type="password" id="a-pass" minlength="6" required autocomplete="${reg ? 'new-password' : 'current-password'}"></div>
   <div class="err">${esc(U.authErr)}</div><button class="btn" type="submit">${reg ? 'Зарегистрироваться' : 'Войти'}</button></form>
   ${!U.google ? '' : `<p class="mut small" style="text-align:center;margin:12px 0 8px">или</p><button type="button" class="btn alt" data-google="1" style="width:100%;display:flex;align-items:center;justify-content:center;gap:10px"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.500-4.8 7.200l7.500 5.800c4.400-4.100 7.100-10.100 7.100-17.500z"/><path fill="#FBBC05" d="M10.4 28.700c-.5-1.500-.8-3.100-.8-4.700s.3-3.200.8-4.700l-7.800-6.100C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.800-6.100z"/><path fill="#34A853" d="M24 48c6.200 0 11.500-2.100 15.300-5.600l-7.500-5.800c-2.100 1.400-4.700 2.200-7.800 2.200-6.400 0-11.800-4.100-13.600-9.800l-7.800 6.100C6.500 42.600 14.600 48 24 48z"/></svg>${reg ? 'Зарегистрироваться через Google' : 'Войти через Google'}</button>`}
   ${reg ? '' : '<p style="text-align:center"><button class="chip" data-auth="forgot">Забыли пароль?</button></p>'}
   ${DEMO ? '<p class="mut small" style="text-align:center">Пробный режим: первый зарегистрированный становится учителем.</p>' : ''}</div>`;
}
const newPassView = () => `<div class="auth"><form class="form card" id="f-newpass"><h3>Новый пароль</h3><div><label for="np">Пароль (не меньше 6 символов)</label><input type="password" id="np" minlength="6" required autocomplete="new-password"></div><div class="err">${esc(U.authErr)}</div><button class="btn">Сохранить пароль</button></form></div>`;
const nameView = () => `<div class="auth"><form class="form card" id="f-name"><h3>Как вас зовут?</h3><div><label for="nm">Имя и фамилия</label><input type="text" id="nm" required></div><button class="btn">Сохранить</button></form></div>`;
const joinView = () => `<div class="auth"><div class="cover"><div class="ar big">أَهْلًا وَسَهْلًا</div><p>Чтобы начать, вступите в группу по коду от учителя</p></div><form class="form card" id="f-join"><div><label for="jc">Код группы</label><input type="text" id="jc" required autocomplete="off" style="text-transform:uppercase;letter-spacing:.1em"></div><button class="btn">Вступить</button></form></div>`;

const V = {
  home() {
    const me = D.me, xpIn = me.xp % 200, rank = Math.floor(me.xp / 200) + 1, dn = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'], d = today(), ti = (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const act = me.last_active === d ? 1 : 0, run = me.streak && (me.last_active === d || me.last_active === addDays(d, -1)) ? me.streak : 0;
    const week = dn.map((_, i) => { const back = ti - i; if (back < 0) return 0; const end = act ? 0 : 1; return back >= end && back < end + run ? 1 : 0 });
    const board = D.board.slice().sort((a, b) => b.xp - a.xp), lc = lastCourse() || 'nahw', nx = nextLesson(lc), p = D.tasks.find(taskOpen), td = termOfDay();
    const tabs = ['week', 'day', 'all'].map(x => `<button class="chip ${U.period === x ? 'on' : ''}" data-period="${x}">${{ day: 'Сегодня', week: 'Неделя', all: 'Всё время' }[x]}</button>`).join('');
    return `${dailyCard()}
     <section class="cover" style="margin-top:14px"><div><div class="ar big">أَهْلًا وَسَهْلًا</div><p>${esc(me.full_name)}, рады вас видеть! Несколько минут в день — и правила запомнятся.</p>
      <div class="stat"><div><b>${run}</b>дней подряд</div><div><b>${me.xp}</b>очков</div><div><b>${rank}</b>ранг</div></div>
      <div class="lvl"><i style="width:${xpIn / 2}%"></i></div><p class="small">${200 - xpIn} очков до ранга ${rank + 1}</p></div>
      <div><div class="small" style="opacity:.85">Эта неделя</div><div class="week">${week.map((x, i) => `<div class="day ${x ? 'd' : ''} ${i === ti ? 't' : ''}">${dn[i]}</div>`).join('')}</div>
      <button class="btn sun" style="width:100%;margin-top:16px" data-act="quick" ${(D.pool || []).length >= 4 ? '' : 'disabled'}>Быстрая тренировка</button></div></section>
     ${COURSES.map(courseCard).join('')}
     <div class="grid" style="margin-top:14px">
      <div class="card">${nx ? `<span class="tag">Рекомендуем</span><h3 style="margin-top:8px">${lvName(nx.lv)} · урок ${nx.n}</h3><p class="mut small" style="margin:0 0 12px">${arw(nx.title)}</p><button class="btn" data-open="${nx.lv}:${nx.n}">Открыть урок</button>` : `<span class="tag ok">Все уроки пройдены</span><h3 style="margin-top:8px">Отлично!</h3><p class="mut small">Новые уроки появятся здесь.</p>`}</div>
      <div class="card">${p ? `<span class="tag late">${p.kind === 'exam' ? 'Экзамен' : 'Задание'} до ${fmtDT(p.due)}</span><h3 style="margin-top:8px">${esc(p.title)}</h3><p class="mut small" style="margin:0 0 12px">${plural(p.n, 'вопрос', 'вопроса', 'вопросов')}${p.kind === 'exam' ? ` · ${p.minutes} мин` : ''}</p><button class="btn" data-task="${p.id}">${p.kind === 'exam' ? 'Начать экзамен' : 'Выполнить'}</button>` : `<span class="tag ok">Все задания сданы</span><h3 style="margin-top:8px">Отлично!</h3><p class="mut small">Новые задания появятся здесь.</p>`}</div>
      ${td ? `<div class="card" style="text-align:center"><span class="tag">Термин дня</span><div class="ar" style="font-size:42px;margin:6px 0">${esc(td.ar)}</div><div class="mut">${arw(td.ru)}</div></div>` : ''}
     </div>
     <h2>Рейтинг группы «${esc(D.group.name)}»</h2><div class="row" style="margin:10px 0">${tabs}</div>${boardList(board.slice(0, 10))}${board.findIndex(x => x.id === me.id) >= 10 ? `<p class="mut small">Ваше место: ${board.findIndex(x => x.id === me.id) + 1}</p>` : ''}`;
  },
  lessons() {
    if (!U.course) return `<h2>Уроки</h2>${COURSES.map(courseCard).join('')}`;
    const C = CR(U.course), levels = LEVELS.filter(L => L.c === C.id);
    if (!U.level) return `<button class="chip" data-course="">← Науки</button><div class="chead ${C.id}"><span class="ar">${C.ar}</span><h2>${C.title} <span>(${C.sub})</span></h2></div>` + levels.map(L => {
      const tot = lastN(L.n), done = isT() ? 0 : lvDone(L.n), op = opened(L.n, 1);
      return `<button class="li lvc" data-level="${L.n}"><span class="book b${L.num}" aria-hidden="true"></span><span class="grow"><span class="t">Уровень ${L.num}. ${esc(L.title)}</span><span class="sub2">${arw(L.book)} · ${plural(tot, 'урок', 'урока', 'уроков')}</span>${isT() ? '' : `<span class="prog"><i style="width:${tot ? done / tot * 100 : 0}%"></i></span>`}</span><span>${isT() ? '›' : op ? (done === tot && tot ? '<span class="tag ok">✓</span>' : `<span class="mut small">${done}/${tot}</span> ›`) : '🔒'}</span></button>`
    }).join('');
    const L = LV(U.level), ls = D.idx[L.n]?.lessons || []; let unit = '';
    return `<button class="chip" data-level="">← ${C.title}: уровни</button><div class="les"><h2>Уровень ${L.num}. ${esc(L.title)}</h2><p class="mut small">${arw(L.book)}</p>` + ls.map(l => {
      const p = pr(L.n, l.n), op = opened(L.n, l.n), hd = l.unit && l.unit !== unit ? `<h3 class="unit">${arw(l.unit.replace(/\s*\(\d+ уро\S+\)$/, ''))}</h3>` : ''; if (l.unit) unit = l.unit;
      const st = p?.passed ? `<span class="tag ok">✓ ${p.best}%</span>` : p?.attempts ? `<span class="tag late">${p.best}%</span>` : op ? (isSarf(L.n) && !isT() && !l.final ? `<span class="tag">${(p?.practice_best || 0) >= PRACT ? 'шаг 2 · тест' : 'шаг 1 · упражнения'}</span>` : '') : '🔒';
      return hd + `<button class="li" ${op ? `data-open="${L.n}:${l.n}"` : 'disabled style="opacity:.55"'}><span><span class="mut" style="margin-right:8px">${l.n}</span>${arw(l.title)}${l.review ? ' <span class="tag">проверка</span>' : ''}</span><span>${st}</span></button>`
    }).join('') + '</div>';
  },
  stats() {
    const tabs = ['day', 'week', 'all'].map(p => `<button class="chip ${U.period === p ? 'on' : ''}" data-period="${p}">${{ day: 'Сегодня', week: 'Неделя', all: 'Всё время' }[p]}</button>`).join('');
    const rows = c => LEVELS.filter(L => L.c === c.id).map(L => { const tot = lastN(L.n), done = lvDone(L.n); return `<div class="item"><div class="grow"><b>Уровень ${L.num}.</b> ${esc(L.title)}<span class="prog" style="display:block;margin-top:6px"><i style="width:${tot ? done / tot * 100 : 0}%"></i></span></div><b>${done}/${tot}</b></div>` }).join('');
    return `<h2>Прогресс</h2><div class="card"><div class="stat dark"><div><b>${D.me.xp}</b>очков</div><div><b>${Math.floor(D.me.xp / 200) + 1}</b>ранг</div><div><b>${D.me.streak || 0}</b>дней подряд</div><div><b>${D.srs.total}</b>вопросов в повторении</div></div></div>
     ${COURSES.map(c => `<h3 style="margin-top:20px">${c.title} (${c.sub})</h3><div class="list">${rows(c)}</div>`).join('')}
     <h3 style="margin-top:20px">Рейтинг группы</h3><div class="row" style="margin:10px 0">${tabs}</div><div class="card">${boardList(D.board.slice().sort((a, b) => b.xp - a.xp))}</div>`;
  },
  rating() {
    const tabs = ['day', 'week', 'all'].map(p => `<button class="chip ${U.period === p ? 'on' : ''}" data-period="${p}">${{ day: 'Сегодня', week: 'Неделя', all: 'Всё время' }[p]}</button>`).join('');
    const sel = isT() ? groupSel() : '';
    return `<h2>Рейтинг</h2>${sel}<div class="row" style="margin:10px 0">${tabs}</div><div class="card">${boardList(D.board.slice().sort((a, b) => b.xp - a.xp))}</div>`;
  },
  groups() {
    const vis = visGroups(), g = D.groups.find(x => x.id === U.grp && vis.includes(x));
    const chips = `<div class="row" style="margin-bottom:6px">${[['all', 'Все'], ['m', 'Мужской класс'], ['f', 'Женский класс']].map(([k, t]) => `<button class="chip ${U.sec === k ? 'on' : ''}" data-sec="${k}">${t}</button>`).join('')}</div>`;
    const form = `<form class="row" id="f-grp" style="gap:8px"><input type="text" id="gn" required placeholder="Название" style="max-width:320px" aria-label="Название группы"><select id="gg" aria-label="Класс" style="width:auto"><option value="">Без класса</option><option value="m" ${U.sec === 'm' ? 'selected' : ''}>Мужской класс</option><option value="f" ${U.sec === 'f' ? 'selected' : ''}>Женский класс</option></select><button class="btn alt">Создать</button></form>`;
    if (!D.groups.length) return `<h1>Создайте первую группу</h1><p class="mut">Ученики вступят в неё по коду приглашения.</p><div class="card" style="margin-top:14px">${form}</div>`;
    if (!g) return `${chips}<h1>${U.sec === 'm' ? 'Мужской класс' : 'Женский класс'}</h1><p class="mut">В этом классе пока нет групп. Создайте первую.</p><div class="card" style="margin-top:14px">${form}</div>`;
    const rows = D.members.slice().sort((a, b) => b.xp - a.xp), last = D.tasks.slice(0, 3), d = today(), old = addDays(d, -2), others = D.groups.filter(x => x.id !== g.id);
    const res = (t, id) => { const a = t.attempts.find(x => x.student_id === id); return a?.finished_at ? Math.round(a.ok / a.n * 100) + '%' : a ? '<span class="tag late">прервал(а)</span>' : '<span class="tag late">нет</span>' };
    const tr = r => `<tr><td>${esc(r.full_name)}${U.edit?.id === r.id ? `<form class="row" id="f-rename" style="margin-top:8px;gap:8px"><input type="text" id="rn" value="${esc(r.full_name)}" required style="flex:1;min-width:140px"><button class="btn sm">Сохранить</button></form>` : ''}</td><td class="n">${r.xp}</td><td class="n hide-s">${r.streak || 0}</td><td class="n hide-s">${r.last_active ? fmtS(r.last_active) : '—'}</td>${last.map(t => `<td class="n">${res(t, r.id)}</td>`).join('')}
      <td style="white-space:nowrap"><button class="btn sm alt" data-edit="name:${r.id}" title="Исправить имя" aria-label="Исправить имя ученика">✎ Имя</button> ${others.length ? `<select data-mv="${r.id}" aria-label="Перевести ученика" style="width:auto;max-width:130px"><option value="">Перевести…</option>${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select> ` : ''}<button class="btn sm del" data-rm="${r.id}">Убрать</button></td></tr>`;
    return `${chips}<div class="row" style="justify-content:space-between"><div><h1>${esc(g.name)}</h1><p class="mut" style="margin:0">${plural(rows.length, 'ученик', 'ученика', 'учеников')}${g.gender ? ` · <b>${g.gender === 'm' ? 'Мужской класс' : 'Женский класс'}</b>` : ''}</p></div>
     ${vis.length > 1 ? `<select id="g-sel" aria-label="Группа" style="width:auto">${vis.map(x => `<option value="${x.id}" ${x.id === g.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}</div>
     <div class="grid" style="margin:16px 0"><div class="card"><div class="mut small">Код приглашения — продиктуйте или отправьте ученикам</div><div class="code">${esc(g.invite_code)}</div><button class="btn sm alt" data-copy="${esc(g.invite_code)}">Скопировать приглашение</button></div>
     <div class="card"><div class="mut small">Занимались сегодня</div><div style="font-size:34px;font-weight:800">${rows.filter(r => r.last_active === d).length} из ${rows.length}</div><div class="small mut">${rows.filter(r => !r.last_active || r.last_active < old).length} не заходили 3+ дня</div></div></div>
     ${rows.length ? `<div class="scroll"><table><thead><tr><th>Ученик</th><th class="n">Очки</th><th class="n hide-s">Серия</th><th class="n hide-s">Был(а)</th>${last.map(t => `<th class="n" title="${esc(t.title)}">${esc(t.title.slice(0, 14))}${t.title.length > 14 ? '…' : ''}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>` : '<p class="mut">Пока никто не вступил. Отправьте ученикам ссылку на приложение и код.</p>'}
     <h2>Новая группа</h2>${form}`;
  },
  tasks() { return isT() ? tasksTeacher('hw') : tasksStudent() },
  exam() { return tasksTeacher('exam') },
  messages() { return messagesView() },
  progress() {
    const lv = U.plevel, c = D.idx[lv]; if (!U.grp) return '<p class="mut">Сначала создайте группу.</p>';
    const ls = c.lessons;
    const cell = (sid, n) => { const p = D.mprog.find(x => x.student_id === sid && x.level === lv && x.lesson === n); if (!p) return '<td class="n mut">·</td>';
      const col = p.passed ? 'var(--ok)' : p.attempts ? 'var(--cor)' : 'var(--mut)'; return `<td class="n" title="попыток: ${p.attempts}, решено в упражнениях: ${p.practiced}" style="color:${col};font-weight:700">${p.attempts ? p.best + (p.passed ? '✓' : '') : '✎'}</td>` };
    return `<h1>Статистика</h1><p class="mut" style="margin:0 0 8px">${lvName(lv)}</p>${groupSel()}<div class="row" style="margin:8px 0">${LEVELS.map(L => `<button class="chip ${lv === L.n ? 'on' : ''}" data-plevel="${L.n}">${CR(L.c).title} ${L.num}</button>`).join('')}</div><p class="mut small">✓ — тест урока пройден (≥ ${c.pass_pct}%), число — лучший результат теста, ✎ — решал только упражнения. Наведите на ячейку, чтобы увидеть попытки.</p>
     <div class="card scroll"><table><thead><tr><th>Ученик</th><th>Очки</th><th>Серия</th>${ls.map(l => `<th title="${esc(l.title)}">${l.n}</th>`).join('')}</tr></thead><tbody>
     ${D.members.map(m => `<tr><td><b>${esc(m.full_name)}</b><div class="mut small">был(а) ${m.last_active || '—'}</div></td><td class="n">${m.xp}</td><td class="n">${m.streak || 0}</td>${ls.map(l => cell(m.id, l.n)).join('')}</tr>`).join('') || `<tr><td colspan="${ls.length + 3}" class="mut">В группе пока нет учеников.</td></tr>`}</tbody></table></div>
     <h2>Рейтинг группы</h2><div class="row" style="margin:10px 0">${['day', 'week', 'all'].map(p => `<button class="chip ${U.period === p ? 'on' : ''}" data-period="${p}">${{ day: 'Сегодня', week: 'Неделя', all: 'Всё время' }[p]}</button>`).join('')}</div><div class="card">${boardList(D.board.slice().sort((a, b) => b.xp - a.xp))}</div>`;
  },
};
function courseCard(c) {
  const lv = isT() ? null : curLevel(c.id), L = lv && LV(lv), tot = lv ? lastN(lv) : 0, done = lv ? lvDone(lv) : 0;
  return `<button class="li crs ${c.id}" data-course="${c.id}"><span class="cic ar" aria-hidden="true">${c.ar}</span><span class="grow"><span class="t">${c.title}</span><span class="sub2">(${c.sub})${L ? ` · уровень ${L.num}: ${done} из ${tot}` : ''}</span></span><span>›</span></button>`;
}
const visGroups = () => D.groups.filter(g => U.sec === 'all' || g.gender === U.sec);
const MON = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const fmtS = d => { const [, m, day] = d.split('-'); return +day + ' ' + MON[m - 1] };
const fmtD = d => d ? d.split('-').reverse().join('.') : '';
const fmtDT = x => new Date(x).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dtLocal = ms => { const x = new Date(ms - new Date().getTimezoneOffset() * 60000); return x.toISOString().slice(0, 16) };
const taskLessons = t => t.lessons?.length ? t.lessons.map(x => x.split('.').map(Number)) : Array.from({ length: t.lesson_to - t.lesson_from + 1 }, (_, i) => [t.level, t.lesson_from + i]);
const taskMeta = t => { const ls = taskLessons(t), lv = [...new Set(ls.map(x => x[0]))], ex = t.kind === 'exam';
  return `${lv.map(lvName).join(', ')} · ${plural(ls.length, 'урок', 'урока', 'уроков')} · ${plural(t.n, 'вопрос', 'вопроса', 'вопросов')}${ex ? ` · ${t.minutes} мин` : ''} · ${ex ? `с ${fmtDT(t.open_from)} по ${fmtDT(t.due)}` : `сдать до ${fmtDT(t.due)}`}${t.pass_pct ? ` · проходной балл ${t.pass_pct}%` : ''}` };
const taskVis = t => t.kind === 'hw' || (t.show_results !== false && Date.now() > +new Date(t.due));   // виден ли ученику результат
const passTag = (t, a) => t.pass_pct ? (a.ok / a.n * 100 >= t.pass_pct ? ' · сдан' : ' · не сдан') : '';
function taskAct(t) {
  const a = t.mine, now = Date.now(), open = +new Date(t.open_from), due = +new Date(t.due);
  if (a?.finished_at) return taskVis(t) ? `<span class="tag ${t.pass_pct && a.ok / a.n * 100 < t.pass_pct ? 'late' : 'ok'}">${a.ok} из ${a.n}${passTag(t, a)}${a.late ? ' · с опозданием' : ''}</span>` : `<span class="tag ok">сдано${t.show_results !== false ? ' · результат после закрытия' : ''}</span>`;
  if (a) return '<span class="tag late">попытка прервана</span>';
  if (now < open) return `<span class="tag">откроется ${fmtDT(t.open_from)}</span>`;
  if (t.kind === 'exam' && now > due) return '<span class="tag late">срок прошёл</span>';
  return `<button class="btn sm" data-task="${t.id}">${t.kind === 'exam' ? 'Начать экзамен' : 'Выполнить'}</button>`;
}
const taskOpen = t => !t.mine && Date.now() >= +new Date(t.open_from) && (t.kind === 'hw' || Date.now() <= +new Date(t.due));
function tasksStudent() {
  const row = t => `<div class="item" style="flex-wrap:wrap"><div class="grow"><b>${esc(t.title)}</b> <span class="tag">${t.kind === 'exam' ? 'экзамен' : 'домашнее задание'}</span><div class="mut small">${taskMeta(t)}${t.kind === 'hw' && !t.mine && Date.now() > +new Date(t.due) ? ' · <b>срок прошёл, сдайте с опозданием</b>' : ''}</div></div>${taskAct(t)}</div>`;
  return `<h1>Задания</h1><p class="mut small">Попытка одна. Экзамен идёт по времени; домашнее задание — 3 очка за верный ответ и +20 за все верные.</p><div class="list">${D.tasks.map(row).join('') || '<p class="mut">Учитель пока ничего не задал.</p>'}</div>`;
}
function lessonTree() {
  return COURSES.map(c => LEVELS.filter(L => L.c === c.id).map(L => {
    const ls = (D.idx[L.n]?.lessons || []).filter(l => !l.review), units = [];
    for (const l of ls) { const u = l.unit || ''; if (u && units.length && units[units.length - 1].u === u) units[units.length - 1].ls.push(l); else units.push({ u, ls: [l] }) }
    const box = (label, arr) => `<label class="ck"><input type="checkbox" name="les" value="${arr.map(l => L.n + '.' + l.n).join(',')}"> ${label}</label>`;
    return `<details class="tree"><summary>${c.title} · уровень ${L.num} <span class="mut small">${esc(L.title)}</span></summary><label class="ck"><input type="checkbox" data-all="1"> <b>Весь уровень</b> <span class="mut small">(${plural(ls.length, 'урок', 'урока', 'уроков')})</span></label>
      ${units.map(x => x.u ? box(`${arw(x.u.replace(/\s*\(\d+ уро\S+\)$/, ''))} <span class="mut small">(уроки ${x.ls[0].n}${x.ls.length > 1 ? '–' + x.ls[x.ls.length - 1].n : ''})</span>`, x.ls) : x.ls.map(l => box(`${l.n}. ${arw(l.title)}`, [l])).join('')).join('')}</details>`;
  }).join('')).join('');
}
function tasksTeacher(kind) {
  if (!U.grp) return '<p class="mut">Сначала создайте группу.</p>';
  const ex = kind === 'exam', list = D.tasks.filter(t => t.kind === kind), now = Date.now();
  const res = t => D.members.filter(m => !t.students || t.students.includes(m.id)).map(m => { const a = t.attempts.find(x => x.student_id === m.id); return `<tr><td>${esc(m.full_name)}</td><td class="n">${a?.finished_at ? `<b>${a.ok} из ${a.n}</b> (${Math.round(a.ok / a.n * 100)}%)${passTag(t, a)}${a.late ? ' · поздно' : ''}` : a ? 'прервал(а)' : '<span class="mut">не сдавал(а)</span>'}</td></tr>` }).join('');
  return `<h1>${ex ? 'Экзамен' : 'Задания'}</h1>${groupSel()}
   <h2>${ex ? 'Новый экзамен' : 'Новое домашнее задание'}</h2>
   <form class="form card" id="f-task" data-kind="${kind}">
    <div><label for="tt">Название</label><input type="text" id="tt" required maxlength="120" value="${ex ? 'Экзамен, ' + new Date().toLocaleString('ru-RU', { month: 'long', year: 'numeric' }) : ''}" placeholder="${ex ? '' : 'Например: Признаки имени'}"></div>
    <div><label>${ex ? 'Какие уроки входят в экзамен' : 'По каким урокам задание'}</label><p class="mut small" style="margin:0 0 6px">Раскройте уровень и отметьте бабы или уроки. Можно выбрать из нескольких уровней.</p>${lessonTree()}</div>
    <div class="row" style="gap:16px"><div><label for="tn">Вопросов</label><input type="text" inputmode="numeric" id="tn" value="${ex ? 30 : 15}" required style="width:90px"></div>${ex ? '<div><label for="tm">Минут</label><input type="text" inputmode="numeric" id="tm" value="40" required style="width:90px"></div>' : ''}</div>
    <div class="row" style="gap:16px"><div><label for="ts">Открывается</label><input type="datetime-local" id="ts" value="${dtLocal(now)}" required style="width:auto"></div><div><label for="td">${ex ? 'Закрывается' : 'Срок сдачи'}</label><input type="datetime-local" id="td" value="${dtLocal(now + (ex ? 2 : 7) * 864e5)}" required style="width:auto"></div></div>
    ${ex ? `<div><label for="tp">Проходной балл, % от всего экзамена</label><input type="text" inputmode="numeric" id="tp" value="85" style="width:90px"><p class="mut small" style="margin:6px 0 0">0 — без проходного балла.</p></div>
    <label class="ck"><input type="checkbox" id="tsr" checked> <b>Показать ученикам результат после закрытия экзамена</b></label>` : ''}
    <div><label>Кому</label><p class="mut small" style="margin:0 0 6px">Если никого не отметить, ${ex ? 'экзамен' : 'задание'} получит вся группа. Если отметить учеников, его увидят только они.</p>
     <details class="tree"><summary>Только выбранным ученикам</summary>${D.members.map(m => `<label class="ck"><input type="checkbox" name="stu" value="${m.id}"> ${esc(m.full_name)}</label>`).join('') || '<p class="mut small">В группе пока нет учеников.</p>'}</details></div>
    <button class="btn">${ex ? 'Создать экзамен' : 'Задать группе'}</button></form>
   <h2>${ex ? 'Назначенные экзамены' : 'Заданные'}</h2>${list.map(t => `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><div><b>${esc(t.title)}</b>${t.students ? ` <span class="tag">выбранным: ${t.students.length}</span>` : ''}<div class="mut small">${taskMeta(t)}</div></div><button class="btn sm del" data-deltask="${t.id}">Удалить</button></div>
     <details style="margin-top:8px"><summary class="small" style="cursor:pointer;font-weight:700">Результаты: сдали ${t.attempts.filter(a => a.finished_at).length} из ${t.students ? t.students.length : D.members.length}</summary><table><tbody>${res(t)}</tbody></table></details></div>`).join('') || `<p class="mut">Пока ничего не ${ex ? 'назначено' : 'задано'}.</p>`}`;
}
function messagesView() {
  const opts = [`<option value="all:">Всем ученикам</option>`, `<option value="class:m">Мужской класс</option>`, `<option value="class:f">Женский класс</option>`]
    .concat(D.groups.map(g => `<option value="group:${g.id}">Группа: ${esc(g.name)}</option>`), D.members.map(m => `<option value="student:${m.id}">${esc(m.full_name)}</option>`));
  return `<h1>Сообщения</h1><form class="form card" id="f-msg"><div><label for="mk">Кому</label><select id="mk">${opts.join('')}</select><div class="mut small">Отдельные ученики — из выбранной группы.</div></div>
    <div><label for="mt">Заголовок</label><input type="text" id="mt" required maxlength="120"></div><div><label for="mb">Текст</label><textarea id="mb" required maxlength="4000"></textarea></div><button class="btn">Отправить</button></form>
   <h3 style="margin-top:22px">Отправленные</h3><div class="list">${D.sent.map(m => `<div class="item" style="flex-wrap:wrap"><div class="grow"><b>${esc(m.title)}</b><div class="mut small">${esc(m.target)} · ${fmtD(m.created_at.slice(0, 10))} · прочитали ${m.read} из ${m.total}</div><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(m.body)}</div></div><button class="btn sm del" data-delmsg="${m.id}">Удалить</button></div>`).join('') || '<p class="mut">Пока ничего не отправлено.</p>'}</div>`;
}
async function openInbox() {
  $('ov').classList.add('show');
  $('ov').innerHTML = `<div class="qz"><div class="qtop"><button class="x" data-act="close" aria-label="Закрыть">×</button><b>Сообщения учителя</b></div><div class="list" style="margin-top:14px">${D.inbox.map(m => `<div class="item" style="${m.read ? '' : 'border-color:var(--ind)'}"><div class="grow"><b>${esc(m.title)}</b><div class="mut small">${fmtD(m.created_at.slice(0, 10))}${m.read ? '' : ' · новое'}</div><div style="white-space:pre-wrap;margin-top:6px">${esc(m.body)}</div></div></div>`).join('') || '<p class="mut">Сообщений пока нет.</p>'}</div></div>`;
  if (D.inbox.some(m => !m.read)) { await API.markRead(); D.inbox = await API.inbox(D.me.id); bell() }
}
const groupSel = () => D.groups.length > 1 ? `<div class="row">${D.groups.map(g => `<button class="chip ${U.grp === g.id ? 'on' : ''}" data-grp="${g.id}">${esc(g.name)}</button>`).join('')}</div>` : '';
const boardList = rows => rows.length ? `<div class="list">${rows.map((r, i) => `<div class="item" style="${r.id === D.me.id ? 'border-color:var(--ind)' : ''}"><b style="width:24px">${i + 1}</b><div class="grow">${esc(r.full_name)}<div class="mut small">${plural(r.passed, 'урок пройден', 'урока пройдено', 'уроков пройдено')}</div></div><b>${r.xp}</b></div>`).join('')}</div>` : '<p class="mut">Пока пусто.</p>';

function lessonView() {
  const [lv, n] = U.lesson, c = D.content[lv], l = c.lessons.find(x => x.n === n), p = pr(lv, n);
  const tables = (l.tables || []).map(t => `<div class="card scroll" style="margin-top:14px"><h3>${arw(t.title)}</h3><table><thead><tr>${t.head.map(h => `<th>${arw(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(x => `<td class="${isAr(x) ? 'ar tcell' : ''}">${isAr(x) ? esc(x) : arw(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('');
  const ayat = (l.ayat || []).length ? `<div class="card" style="margin-top:14px"><h3>Из Корана <span class="mut small" style="font-weight:600">· чтение Хафса от Асыма</span></h3>${l.ayat.map(a => `<div class="ayah"><div class="ar">﴿${esc(a.text)}﴾</div><div class="mut small">${esc(a.sura)} (${a.sura_no}), ${a.ayah}${a.meaning ? ` · смысл: «${esc(a.meaning)}»` : ''}</div>${a.note ? `<div class="small"><b>${arw(a.note)}</b></div>` : ''}</div>`).join('')}</div>` : '';
  const vhead = v => v.source.includes('مائة المعاني') ? 'Из «Ста байтов» <span class="mut small" style="font-weight:600">· читать и разбирать, наизусть не учить</span>' : v.source.includes('لامية') ? 'Из «Ламийи» <span class="mut small" style="font-weight:600">· дополнительно, без заучивания</span>' : v.source.includes('شذا') ? 'Из «Шазы»' : v.source.includes('المفتاح') ? 'Из «Мифтаха»' : v.source.includes('مراح') ? 'Из «Мараха»' : 'Из «Бакуры»';
  const bayt = m => typeof m === 'string' ? `<div class="ar verse">${esc(m.replace(' ... ', ' ۞ '))}</div>` : `<div class="bayt"><div class="ar verse">${esc(m.ar.replace(' ... ', ' ۞ '))}</div><p class="bm"><b>Смысл:</b> ${arw(m.ru)}</p>${(m.words || []).length ? `<p class="bw">${m.words.map(w => `<span><span class="ar">${esc(w[0])}</span> — ${esc(w[1])}</span>`).join('')}</p>` : ''}</div>`;
  const vs = [].concat(l.verses || []).map(v => `<div class="card" style="margin-top:14px"><h3>${vhead(v)}</h3>${v.lines.map(bayt).join('')}<p class="mut small">${arw(v.note)}<br>${arw(v.source)}</p></div>`).join('');
  const sharh = (l.sharh || []).length ? `<div class="card" style="margin-top:14px"><h3>${lv >= 22 ? 'Текст книги и разбор' : 'Шарх урока'}</h3>${l.sharh.map((x, i) => `<details class="sh"${i === 0 ? ' open' : ''}><summary>${arw(x.title)}</summary>${x.matn.map(bayt).join('')}${x.body.map(t => `<p>${arw(t)}</p>`).join('')}${x.src ? `<p class="mut small">${arw(x.src)}</p>` : ''}</details>`).join('')}</div>` : '';
  const terms = (l.terms || []).length ? `<div class="card" style="margin-top:14px"><h3>Термины</h3>${l.terms.map(t => `<div class="term"><span class="ar">${esc(t.ar)}</span><span>${arw(t.ru)}</span></div>`).join('')}</div>` : '';
  const exs = (l.examples || []).length ? `<div class="card" style="margin-top:14px"><h3>Примеры</h3>${l.examples.map(x => `<div class="ayah"><div class="mut small" style="font-weight:700">${arw(x.label)}</div><div class="ar" style="font-size:22px">${esc(x.ar)}</div></div>`).join('')}</div>` : '';
  const wr = l.written && (l.written.ar || []).length ? `<div class="card" style="margin-top:14px"><h3>Письменное задание <span class="mut small" style="font-weight:600">· в тетради, проверяет учитель</span></h3><ol class="wr">${l.written.ar.map(x => `<li class="ar">${esc(x)}</li>`).join('')}</ol>${l.written.ru ? `<p class="mut small">${arw(l.written.ru)}</p>` : ''}</div>` : '';
  const need = l.test_n, pass = c.pass_pct, sarf = isSarf(lv), pbest = p?.practice_best || 0, pdone = pbest >= PRACT || !!p?.passed, topen = testOpen(lv, n);
  return `<button class="chip" data-act="back">← ${lvName(lv)}</button>
   <h1 style="margin:.4em 0 .1em">${n}. ${arw(l.title)}</h1><p class="mut" style="margin:0">${arw(l.goal)}</p>
   ${p ? `<p>${p.passed ? `<span class="tag ok">Пройден · лучший результат ${p.best}%</span>` : p.attempts ? `<span class="tag late">Лучший результат ${p.best}% · нужно ${pass}%</span>` : ''}</p>` : ''}
   <div class="card" style="margin-top:14px">${l.theory.map(t => `<p>${arw(t)}</p>`).join('')}</div>${terms}${exs}${sharh}${tables}${vs}${ayat}${wr}
   <div class="card sticky-act" style="margin-top:14px">
    ${sarf && !l.final ? `<div class="steps">
      <div class="step"><div class="sn ${pdone ? 'ok' : ''}">${pdone ? '✓' : '1'}</div><div class="sb"><b>Шаг 1. Упражнения</b><span class="mut small">${pdone ? `Пройдено · лучший результат ${pbest}%` : pbest ? `Лучший результат ${pbest}% · нужно ${PRACT}%` : `Тренировка: ${[(l.terms || []).length ? 'термины' : '', l.questions.some(q => rootItem(q)) ? 'корень' : '', pronTables(l).length ? 'таблица' : '', (l.drills || []).some(d => d.t === 'pairs') ? 'пары' : '', (l.drills || []).some(d => d.t === 'sort') ? 'группы' : '', (l.drills || []).some(d => d.t === 'fill') ? 'цепочка форм' : '', 'вопросы'].filter(Boolean).join(', ')}. Нужно ${PRACT}% верных`}</span></div><button class="btn ${topen ? 'alt' : ''} sm" data-quiz="practice">${pdone ? 'Повторить' : 'Начать'}</button></div>
      <div class="step ${topen ? '' : 'off'}"><div class="sn ${p?.passed ? 'ok' : ''}">${p?.passed ? '✓' : topen ? '2' : '🔒'}</div><div class="sb"><b>Шаг 2. Тест</b><span class="mut small">${topen ? `${need} вопросов${pronTables(l).length || (l.drills || []).some(d => d.t === 'fill') || l.review ? ' и таблица' : ''}, без подсказок. Нужно ${pass}% — и откроется следующий урок` : 'Откроется после упражнений'}</span></div><button class="btn ${topen ? '' : 'alt'} sm" data-quiz="test" ${topen ? '' : 'data-locked="1"'}>${p?.passed ? 'Ещё раз' : 'Начать'}</button></div></div>
     <p class="mut small" style="margin:.6em 0 0">Упражнения: 1 очко за верный ответ (до 30 в день на урок). Тест: 2 очка за ответ раз в день, +50 за первое прохождение.</p>`
    : `<div class="row" style="gap:10px">${l.final ? '' : `<button class="btn alt" data-quiz="practice">Упражнения · ${Math.min(20, l.questions.length)} вопросов</button>`}
    <button class="btn" data-quiz="test">${l.final ? 'Экзамен' : 'Тест'} · ${need} вопросов</button></div>
    <p class="mut small" style="margin:.6em 0 0">${sarf ? `Экзамен — без подсказок, разбор ошибок в конце. Открывает следующий уровень при ${pass}% верных.` : `Тест открывает следующий урок при ${pass}% верных. Упражнения: 1 очко за верный ответ (до 30 в день на урок), тест: 2 очка за ответ раз в день, +50 за первое прохождение.`}</p>`}</div>`;
}

/* ===== тест и упражнения ===== */
let Q = null;
async function startQuiz(kind) {
  const [lv, n] = U.lesson, l = D.content[lv].lessons.find(x => x.n === n);
  const mix = n => { const sh = shuf(l.questions.filter(x => x.kind === 'sharh')).slice(0, Math.round(n / 4)); return shuf(sh.concat(shuf(l.questions.filter(x => x.kind !== 'sharh')).slice(0, n - sh.length))); };
  const sarf = isSarf(lv), quiet = sarf && kind === 'test';
  let extra = [], cards = [], want = kind === 'test' ? l.test_n : 20;
  if (sarf) {
    const src = l.review ? covered(lv, l).concat([l]) : [l];   // проверочный урок берёт задания пройденных уроков
    const tb = shuf(src.flatMap(x => pronTables(x).concat(fillDrills(x))))[0];   // таблица спряжения или цепочка форм
    if (tb) extra.push(tb);
    if (kind !== 'test') { const g = shuf(src.flatMap(gameDrills))[0]; if (g) extra.push(g) }   // пары или группы — только в упражнениях
    if (kind !== 'test') want = Math.max(8, want - extra.reduce((a, x) => a + units(x), 0));
    if (kind !== 'test') cards = (l.terms || []).map(t => ({ t: 'card', ar: t.ar, ru: t.ru }));
  }
  const even = k => { const g = {}; shuf(l.questions).forEach(q => (g[q.kind] = g[q.kind] || []).push(q)); const ks = shuf(Object.keys(g)), out = []; for (let i = 0; out.length < k && ks.some(x => g[x].length); i++) { const a = g[ks[i % ks.length]]; if (a.length) out.push(a.pop()) } return shuf(out) };   // поровну из всех тем урока
  const pick0 = l.review ? mix(want) : quiet ? even(want) : shuf(l.questions).slice(0, want);
  const cut = [Math.ceil(pick0.length / 3), Math.ceil(pick0.length * 2 / 3)];
  const pick = cards.concat(extra.length === 2 ? pick0.slice(0, cut[0]).concat(extra[0], pick0.slice(cut[0], cut[1]), extra[1], pick0.slice(cut[1])) : extra.length ? pick0.slice(0, Math.ceil(pick0.length / 2)).concat(extra, pick0.slice(Math.ceil(pick0.length / 2))) : pick0).map(q => q.t ? q : (sarf && rootItem(q)) || q);
  Q = { kind, lv, n, quiet, rev: [], list: pick.map(q => q.options ? ({ ...q, order: shuf(q.options.map((_, i) => i)) }) : q), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], tok: isT() ? Promise.resolve(null) : API.start(`${kind}:${lv}.${n}`).catch(e => { fail(e); return null }) };
  $('ov').classList.add('show'); drawQ();
}
let TM = null;
async function startTask(id) {
  const t = D.tasks.find(x => x.id === id); if (!t) return;
  const ls = taskLessons(t), lvs = [...new Set(ls.map(x => x[0]))], want = new Set(ls.map(x => x.join('.')));
  await Promise.all(lvs.map(loadLevel));
  let pool = []; for (const lv of lvs) for (const l of D.content[lv].lessons) if (!l.review && want.has(lv + '.' + l.n)) pool = pool.concat(l.questions);
  if (pool.length < 3) throw new Error('В этих уроках нет вопросов');
  const st = await API.taskStart(id);
  Q = { kind: 'task', task: t, list: shuf(pool).slice(0, t.n).map(q => ({ ...q, order: shuf(q.options.map((_, i) => i)) })), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], end: t.kind === 'exam' ? new Date(st).getTime() + t.minutes * 60000 : null };
  $('ov').classList.add('show'); drawQ();
  clearInterval(TM); if (Q.end) TM = setInterval(() => { if (!Q || Q.kind !== 'task') return clearInterval(TM); const left = Math.max(0, Q.end - Date.now()), el = $('tm'); if (el) el.textContent = Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0'); if (left <= 0) { clearInterval(TM); toast('Время вышло'); finish() } }, 500);
}
async function finishTask() {
  const t = Q.task, k = Q.ok, log = Q.log; clearInterval(TM);
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>'; let r = null;
  try { r = await API.taskSubmit(t.id, Q.first, k); await API.record(log).catch(() => {}); D.tasks = await API.myTasks(D.me.id); await refreshSrs(); D.me = await API.me(D.me.id); D.board = await API.board(U.period) } catch (e) { fail(e) }
  const ok = r ? r.ok : k;
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">${t.kind === 'exam' ? 'Экзамен сдан' : 'Задание сдано'}</div>${taskVis(t) ? `<div class="score">${Math.round(ok / t.n * 100)}%</div><p>${ok} из ${t.n} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p>` : `<p style="margin:16px 0">${t.show_results !== false ? 'Результат появится в «Заданиях» после закрытия экзамена: ' + fmtDT(t.due) + '.' : 'Результат сообщит учитель.'}</p>`}<p class="mut">Учитель увидит результат.</p><button class="btn" data-act="close">Готово</button></div></div>`;
  Q = null;
}
async function startQuick() {
  const list = shuf(D.pool || []).slice(0, 10); if (list.length < 4) return;
  Q = { kind: 'quick', lv: null, n: null, list: list.map(q => ({ ...q, order: shuf(q.options.map((_, i) => i)) })), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], tok: API.start('quick').catch(e => { fail(e); return null }) };
  $('ov').classList.add('show'); drawQ();
}
async function finishQuick() {
  const total = Q.first, k = Q.ok, log = Q.log;
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>'; let r = null;
  try { const tok = await Q.tok; if (!tok) throw new Error('Нет связи с сервером. Пройдите ещё раз'); r = await API.quick(tok, log); D.me = await API.me(D.me.id); await refreshSrs(); D.board = await API.board(U.period) } catch (e) { fail(e) }
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">Тренировка завершена</div><div class="score">${Math.round(k / total * 100)}%</div><p>${k} из ${total} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p><p class="mut">За быструю тренировку — до 10 очков в день.</p><button class="btn" data-act="close">Готово</button></div></div>`;
  Q = null;
}
async function startDaily() {
  const pl = dailyPlan(); if (pl.list.length < 3) return;
  Q = { kind: 'daily', lv: null, n: null, list: pl.list.map(q => ({ ...q, order: shuf(q.options.map((_, i) => i)) })), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], tok: API.start('daily').catch(e => { fail(e); return null }) };
  $('ov').classList.add('show'); drawQ();
}
/* ===== сарф: карточки терминов, корень, таблица спряжения ===== */
const isSarf = lv => (lv >= 1 && lv <= 4) || (lv >= 11 && lv <= 13) || (lv >= 21 && lv <= 23);   // сарф и баляга: упражнения → тест, карточки, пары, группы
const PRACT = 70;   // сарф: тест открывается после упражнений с таким процентом
const testOpen = (lv, n) => { if (!isSarf(lv) || isT()) return true; const p = pr(lv, n), l = D.content[lv]?.lessons.find(x => x.n === n); return !!(l?.final || p?.passed || (p?.practice_best || 0) >= PRACT) };
const bare = s => s.replace(/[ً-ْٰـ]/g, '');
const nrm = c => 'أإآؤئء'.includes(c) ? 'ء' : c;
// вопрос «найдите корень» → нажать корневые буквы в самом слове (если все они есть в слове как написаны)
function rootItem(q) {
  if (q.kind !== 'root' || !q.ar || !q.options) return null;
  const root = q.options[q.answer].split(' ').filter(Boolean), word = q.ar.trim();
  if (root.length < 3 || root.length > 4 || /\s/.test(word)) return null;
  const cl = []; for (const ch of word) { if (/[ً-ْٰـ]/.test(ch)) { if (cl.length) cl[cl.length - 1].s += ch } else cl.push({ c: ch, s: ch }) }
  if (word.includes('ّ')) return null;   // удвоенную букву дважды не нажать
  let i = 0; for (const x of cl) if (i < root.length && nrm(x.c) === nrm(root[i])) i++;
  if (i < root.length || cl.length <= root.length) return null;   // слово из одних корневых букв — обычным вопросом
  return { t: 'root', id: q.id, kind: q.kind, ar: word, root, cl, explain: q.explain, sel: [] };
}
// таблицы «местоимение → форма»: один столбец, кусок до 7 строк
function pronTables(l) {
  const out = [];
  for (const t of l.tables || []) {
    if (t.head[0] !== 'Местоимение') continue; const tr = t.head[1] === 'Перевод' ? 1 : 0;
    for (let c = tr + 1; c < t.head.length; c++) {
      const rows = t.rows.map(r => ({ pr: r[0], ru: tr ? r[1] : '', f: r[c] })).filter(r => r.f && isAr(r.f));
      if (rows.length < 4) continue;
      const parts = rows.length > 8 ? [rows.slice(0, 6), rows.slice(6)] : [rows];
      for (const p of parts) { const bank = shuf([...new Set(p.map(r => r.f))]); if (bank.length >= 3) out.push({ t: 'table', title: t.title, col: t.head[c], rows: p, bank, fill: p.map(() => null), bad: p.map(() => false), cur: 0 }) }
    }
  }
  return out;
}
const mkTable = (title, col, rows) => { const bank = shuf([...new Set(rows.map(r => r.f))]); return { t: 'table', title, col, rows, bank, fill: rows.map(() => null), bad: rows.map(() => false), cur: 0 } };
// цепочки форм из l.drills: [подпись, вид формы, форма]
const fillDrills = l => (l.drills || []).filter(d => d.t === 'fill').map(d => mkTable(d.title, '', shuf(d.rows.map(r => ({ pr: r[0], ru: r[1], f: r[2] }))).sort((a, b) => d.rows.findIndex(r => r[2] === a.f) - d.rows.findIndex(r => r[2] === b.f))));
// пары и группы из l.drills
function gameDrills(l) {
  return (l.drills || []).map(d => {
    if (d.t === 'pairs') { const used = new Set(), it = []; for (const p of shuf(d.items)) { if (it.length < 5 && !used.has(p[1])) { used.add(p[1]); it.push(p) } } return it.length >= 4 ? { t: 'pairs', title: d.title, left: it.map(p => p[0]), right: shuf(it.map(p => p[1])), map: Object.fromEntries(it), done: [], bad: [], sel: null, miss: null } : null }
    if (d.t === 'sort') { const it = shuf(d.items).slice(0, 8); return { t: 'sort', title: d.title, groups: d.groups, items: it, cur: 0, bad: it.map(() => false), miss: null } }
    return null;
  }).filter(Boolean);
}
const units = x => x.t === 'table' ? x.rows.length : x.t === 'pairs' ? x.left.length : x.t === 'sort' ? x.items.length : 1;
const covered = (lv, l) => { const ls = D.content[lv].lessons, prev = ls.filter(x => x.review && x.n < l.n).map(x => x.n).pop() || 0; return ls.filter(x => x.n > prev && x.n < l.n) };
function drawPairs(q) {
  const done = Q.ans != null;
  $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">${arw(q.title)}</div>
   <div class="pairs" dir="rtl"><div>${q.left.map((w, i) => `<button class="opt ${isAr(w) ? 'ar' : ''} ${q.done.includes(w) ? (q.bad.includes(w) ? 'wrong' : 'good') : q.sel === i ? 'sel' : ''} ${q.miss && q.miss[0] === i ? 'wrong' : ''}" data-pl="${i}" ${q.done.includes(w) ? 'disabled' : ''}>${esc(w)}</button>`).join('')}</div>
   <div>${q.right.map((w, i) => `<button class="opt ${isAr(w) ? 'ar' : ''} ${q.done.some(x => q.map[x] === w) ? 'good' : ''} ${q.miss && q.miss[1] === i ? 'wrong' : ''}" data-pr="${i}" ${q.done.some(x => q.map[x] === w) ? 'disabled' : ''}>${esc(w)}</button>`).join('')}</div></div>
   <div class="fb">${done ? `<div class="fbbox ${q.bad.length ? 'w' : 'g'}">${q.bad.length ? 'Красным отмечены слова, где была ошибка.' : 'Все пары собраны без ошибок!'}</div>${nextBtn()}` : `<p class="mut small" style="text-align:center">Нажмите слово, затем его пару.</p>`}</div></div>`;
}
function pairTap(side, i) {
  const q = Q.list[Q.at]; if (Q.ans != null || q.t !== 'pairs') return; q.miss = null;
  if (side === 'l') { q.sel = i; return drawPairs(q) }
  if (q.sel == null) return; const w = q.left[q.sel];
  if (q.map[w] === q.right[i]) { q.done.push(w); q.sel = null; if (q.done.length === q.left.length) { q.left.forEach(x => { Q.first++; if (!q.bad.includes(x)) Q.ok++ }); Q.ans = true } }
  else { if (!q.bad.includes(w)) q.bad.push(w); q.miss = [q.sel, i] }
  drawPairs(q);
}
function drawSort(q) {
  const done = Q.ans != null, it = q.items[q.cur];
  $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">${arw(q.title)}${done ? '' : ` · ${q.cur + 1} из ${q.items.length}`}</div>
   ${done ? `<div class="sres">${q.items.map((x, i) => `<div class="${q.bad[i] ? 'bad' : 'good'}"><span class="${isAr(x[0]) ? 'ar' : 'small'}">${esc(x[0])}</span><span class="${isAr(q.groups[x[1]]) ? 'ar' : 'small'}">${esc(q.groups[x[1]])}</span></div>`).join('')}</div>` : `<div class="${isAr(it[0]) ? 'ar ' : ''}qbig" style="font-size:${isAr(it[0]) ? 'clamp(32px,8vw,48px)' : '22px;font-weight:700;line-height:1.35'}">${esc(it[0])}</div><div class="bank two" dir="${isAr(q.groups[0]) ? 'rtl' : 'ltr'}">${q.groups.map((g, i) => `<button class="opt ${isAr(g) ? 'ar' : ''} ${q.miss === i ? 'wrong' : ''}" data-sg="${i}">${esc(g)}</button>`).join('')}</div>`}
   <div class="fb">${done ? `<div class="fbbox ${q.bad.some(Boolean) ? 'w' : 'g'}">${q.bad.some(Boolean) ? 'Красным отмечены глаголы, где была ошибка.' : 'Всё разложено без ошибок!'}</div>${nextBtn()}` : ''}</div></div>`;
}
function sortTap(i) {
  const q = Q.list[Q.at]; if (Q.ans != null || q.t !== 'sort') return;
  if (q.items[q.cur][1] === i) { q.miss = null; q.cur++; if (q.cur >= q.items.length) { q.items.forEach((x, j) => { Q.first++; if (!q.bad[j]) Q.ok++ }); Q.ans = true } }
  else { q.bad[q.cur] = true; q.miss = i }
  drawSort(q);
}
const qtop = () => `<div class="qtop"><button class="x" data-act="close" aria-label="Закрыть">×</button><div class="prog"><i style="width:${Q.at / Q.list.length * 100}%"></i></div><span class="small mut">${Q.at + 1}/${Q.list.length}</span></div>`;
const nextBtn = (on = true) => `<button class="btn" style="width:100%" data-act="next" ${on ? '' : 'disabled'}>${Q.at + 1 < Q.list.length ? 'Дальше' : 'Завершить'}</button>`;
function drawCard(q) {
  $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">Термин урока${q.rep ? ' · ещё раз' : ''}</div>
   <div class="tcard"><div class="ar">${esc(q.ar)}</div>${q.open ? `<p>${arw(q.ru)}</p>` : ''}</div>
   <div class="fb">${q.open ? `<div class="row" style="gap:10px"><button class="btn alt" style="flex:1" data-card="again">Повторить ещё</button><button class="btn" style="flex:1" data-card="know">Знаю</button></div>` : `<button class="btn" style="width:100%" data-card="show">Показать перевод</button>`}</div></div>`;
}
function drawRoot(q) {
  const done = Q.ans != null, need = q.root.length, rootSet = [];
  if (done) { let i = 0; q.cl.forEach((x, j) => { if (i < need && nrm(x.c) === nrm(q.root[i])) { rootSet.push(j); i++ } }) }
  const fb = done ? `<div class="fbbox ${Q.ans ? 'g' : 'w'}">${Q.ans ? 'Верно!' : 'Корень:'} <span class="ar">${esc(q.root.join(' '))}</span>${q.explain ? `<div class="small" style="font-weight:400;margin-top:6px">${arw(q.explain)}</div>` : ''}</div>${nextBtn()}`
    : Q.quiet ? nextBtn(q.sel.length === need) : `<button class="btn" style="width:100%" data-act="check" ${q.sel.length === need ? '' : 'disabled'}>Проверить</button>`;
  $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">Нажмите ${need === 3 ? 'три корневые буквы' : 'корневые буквы (' + need + ')'}</div><div class="ar qbig">${esc(q.ar)}</div>
   <div class="lts" dir="rtl">${q.cl.map((x, j) => `<button class="lt ar ${q.sel.includes(j) ? 'sel' : ''} ${done && rootSet.includes(j) ? 'good' : ''} ${done && !Q.ans && q.sel.includes(j) && !rootSet.includes(j) ? 'wrong' : ''}" data-lt="${j}" ${done ? 'disabled' : ''}>${esc(x.c)}</button>`).join('')}</div><div class="fb">${fb}</div></div>`;
}
const rootOk = q => q.sel.slice().sort((a, b) => a - b).map(j => nrm(q.cl[j].c)).join('') === q.root.map(nrm).join('');
function drawTable(q) {
  const full = q.fill.every(x => x != null), done = Q.ans != null;
  $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">${q.col ? 'Заполните таблицу: ' : ''}${arw(q.title)}${q.col ? ' · ' + arw(q.col) : ''}</div>
   <table class="ftab"><tbody>${q.rows.map((r, i) => `<tr><td class="ar">${esc(r.pr)}</td><td class="mut small">${esc(r.ru)}</td><td><button class="cell ar ${!done && i === q.cur ? 'cur' : ''} ${done ? (q.fill[i] === r.f && !q.bad[i] ? 'good' : 'wrong') : q.fill[i] ? 'has' : ''}" data-cell="${i}" ${done || !Q.quiet ? 'disabled' : ''}>${q.fill[i] ? esc(done ? r.f : q.fill[i]) : '&nbsp;'}</button></td></tr>`).join('')}</tbody></table>
   ${done ? '' : `<div class="bank" dir="rtl">${q.bank.map((f, i) => `<button class="opt ar ${q.miss === i ? 'wrong' : ''}" data-bk="${i}">${esc(f)}</button>`).join('')}</div>`}
   <div class="fb">${done ? (Q.quiet ? '' : `<div class="fbbox ${q.bad.some(Boolean) ? 'w' : 'g'}">${q.bad.some(Boolean) ? 'Красным отмечены формы, где была ошибка.' : 'Таблица заполнена без ошибок!'}</div>`) + nextBtn() : Q.quiet ? nextBtn(full) : `<p class="mut small" style="text-align:center">Выберите форму для выделенной строки.</p>`}</div></div>`;
}
function bankTap(i) {
  const q = Q.list[Q.at]; if (Q.ans != null || q.t !== 'table') return; const f = q.bank[i];
  if (Q.quiet) { q.fill[q.cur] = f; const nx = q.fill.findIndex(x => x == null); if (nx >= 0) q.cur = nx; else q.cur = Math.min(q.cur + 1, q.rows.length - 1); return drawTable(q) }
  if (f === q.rows[q.cur].f) { q.fill[q.cur] = f; q.miss = null; q.cur++; if (q.cur >= q.rows.length) { tableScore(q); Q.ans = true } }
  else { q.bad[q.cur] = true; q.miss = i }
  drawTable(q);
}
function tableScore(q) { q.rows.forEach((r, i) => { const ok = q.fill[i] === r.f && !q.bad[i]; Q.first++; if (ok) Q.ok++; else if (Q.quiet) Q.rev.push({ prompt: q.col ? `${q.title} · ${q.col}` : `${q.title}${r.ru ? ' · ' + r.ru : ''}`, ar: r.pr, yours: q.fill[i], right: r.f }) }) }
// тест сарфа: ответ принимается без подсказки, разбор — в конце
function commitQuiet() {
  const q = Q.list[Q.at];
  if (q.t === 'table') return tableScore(q);
  const ok = q.t === 'root' ? rootOk(q) : Q.pick === q.answer;
  Q.first++; if (ok) Q.ok++; Q.log.push({ id: q.id, ok });
  if (!ok) Q.rev.push(q.t === 'root' ? { prompt: 'Корень слова', ar: q.ar, yours: q.sel.slice().sort((a, b) => a - b).map(j => q.cl[j].c).join(' '), right: q.root.join(' '), explain: q.explain } : { prompt: q.prompt, ar: q.ar, yours: q.options[Q.pick], right: q.options[q.answer], explain: q.explain });
}
const revHtml = rev => rev.length ? `<div class="rev"><h3>Разбор ошибок · ${rev.length}</h3>${rev.map(r => { const v = x => isAr(x || '') ? `<span class="ar">${esc(x)}</span>` : arw(x || '—'); return `<div class="rv"><div class="mut small" style="font-weight:700">${arw(r.prompt)}</div>${r.ar ? `<div class="ar" style="font-size:26px">${esc(r.ar)}</div>` : ''}<div class="bad">Ваш ответ: ${v(r.yours)}</div><div class="good">Верно: ${v(r.right)}</div>${r.explain ? `<div class="small mut" style="margin-top:4px">${arw(r.explain)}</div>` : ''}</div>` }).join('')}</div>` : '';

function drawQ() {
  const q = Q.list[Q.at];
  if (q.t === 'card') return drawCard(q);
  if (q.t === 'root') return drawRoot(q);
  if (q.t === 'table') return drawTable(q);
  if (q.t === 'pairs') return drawPairs(q);
  if (q.t === 'sort') return drawSort(q);
  if (Q.quiet) { $('ov').innerHTML = `<div class="qz">${qtop()}<div class="qask">${arw(q.prompt)}</div>${q.ar ? `<div class="ar qbig">${esc(q.ar)}</div>` : ''}<div class="opts">${q.order.map(i => `<button class="opt ${isAr(q.options[i]) ? 'ar' : ''} ${Q.pick === i ? 'sel' : ''}" data-o="${i}">${isAr(q.options[i]) ? esc(q.options[i]) : arw(q.options[i])}</button>`).join('')}</div><div class="fb">${nextBtn(Q.pick != null)}</div></div>`; return }
  const opts = q.order.map(i => `<button class="opt ${isAr(q.options[i]) ? 'ar' : ''}" data-o="${i}">${isAr(q.options[i]) ? esc(q.options[i]) : arw(q.options[i])}</button>`).join('');
  let fb = '';
  if (Q.ans != null) fb = `<div class="fbbox ${Q.ans ? 'g' : 'w'}">${Q.ans ? 'Верно!' : 'Правильный ответ:'}${Q.ans ? '' : `<div>${isAr(q.options[q.answer]) ? `<span class="ar">${esc(q.options[q.answer])}</span>` : arw(q.options[q.answer])}</div>`}${q.explain ? `<div class="small" style="font-weight:400;margin-top:6px">${arw(q.explain)}</div>` : ''}</div><button class="btn" style="width:100%" data-act="next">${Q.at + 1 < Q.list.length ? 'Дальше' : 'Завершить'}</button>`;
  $('ov').innerHTML = `<div class="qz"><div class="qtop"><button class="x" data-act="close" aria-label="Закрыть">×</button><div class="prog"><i style="width:${Q.at / Q.list.length * 100}%"></i></div><span class="small mut">${Q.at + 1}/${Q.list.length}</span>${Q.end ? '<b id="tm" class="small" style="margin-left:8px"></b>' : ''}</div>
   <div class="qask">${arw(q.prompt)}</div>${q.ar ? `<div class="ar qbig">${esc(q.ar)}</div>` : ''}<div class="opts">${opts}</div><div class="fb">${fb}</div></div>`;
  if (Q.ans != null) document.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (+b.dataset.o === q.answer) b.classList.add('good'); else if (+b.dataset.o === Q.pick) b.classList.add('wrong') });
}
function answer(i) {
  const q = Q.list[Q.at]; if (q.t) return; if (Q.quiet) { Q.pick = i; return drawQ() }
  Q.pick = i; Q.ans = i === q.answer;
  if (!q.rep) { Q.first++; if (Q.ans) Q.ok++; Q.log.push({ id: q.id, ok: Q.ans }) }
  if (!Q.ans && (Q.kind === 'practice' || Q.kind === 'daily' || Q.kind === 'quick') && !q.rep) Q.list.push({ ...q, rep: true, order: shuf(q.order) });   // ошибку повторить в конце
  drawQ();
}
async function finishDaily() {
  const total = Q.first, k = Q.ok, sc = Math.round(k / total * 100), log = Q.log;
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>'; let r = null;
  try { const tok = await Q.tok; if (!tok) throw new Error('Нет связи с сервером. Пройдите ещё раз'); r = await API.daily(tok, log); await refreshSrs(); D.dailyDone = await API.dailyDone(D.me.id); D.me = await API.me(D.me.id); D.board = await API.board(U.period) } catch (e) { fail(e) }
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">${r?.first ? 'Норма дня выполнена!' : 'Повторение завершено'}</div><div class="score">${sc}%</div><p>${k} из ${total} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p><p class="mut">Ошибки вернутся завтра, верные ответы — через несколько дней.</p><button class="btn" data-act="close">Готово</button></div></div>`;
  Q = null;
}
async function finish() {
  if (Q.kind === 'daily') return finishDaily();
  if (Q.kind === 'quick') return finishQuick();
  if (Q.kind === 'task') return finishTask();
  const { kind, lv, n } = Q, total = Q.first, k = Q.ok, sc = Math.round(k / total * 100), pass = D.content[lv].pass_pct, log = Q.log, quiet = Q.quiet, rev = Q.rev, fin = !!D.content[lv].lessons.find(x => x.n === n)?.final;
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>';
  let r = null;
  if (!isT()) try { const tok = await Q.tok; if (!tok) throw new Error('Нет связи с сервером. Пройдите ещё раз'); r = await API.submit(tok, kind, lv, n, total, k, pass, fin); await API.record(log).catch(() => {}); D.prog = await API.progress(D.me.id); D.me = await API.me(D.me.id); await refreshSrs(); D.board = await API.board(U.period) } catch (e) { fail(e) }
  const passed = kind === 'test' && sc >= pass, gate = kind === 'practice' && isSarf(lv) && !isT();
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">${kind === 'test' ? (passed ? 'Тест пройден!' : 'Пока не хватает до ' + pass + '%') : sc >= 90 ? 'Отличная работа!' : sc >= 60 ? 'Хороший результат' : 'Стоит повторить'}</div>
   <div class="score">${sc}%</div><p>${k} из ${total} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p>${r?.first_pass ? '<p><span class="tag ok">Следующий урок открыт</span></p>' : ''}
   ${kind === 'test' && !passed ? '<p class="mut">Порешайте упражнения урока и попробуйте снова.</p>' : ''}${gate ? (sc >= PRACT ? (testOpen(lv, n) && !pr(lv, n)?.passed ? `<p><span class="tag ok">Тест открыт</span></p><button class="btn" data-act="totest" style="margin-bottom:10px">Перейти к тесту</button><br>` : '') : `<p class="mut">Чтобы открыть тест, нужно ${PRACT}% верных. Пройдите упражнения ещё раз.</p><button class="btn" data-act="again" style="margin-bottom:10px">Ещё раз</button><br>`) : ''}<button class="btn ${gate && (sc < PRACT || !pr(lv, n)?.passed) ? 'alt' : ''}" data-act="close">Готово</button></div>${quiet ? revHtml(rev) : ''}</div>`;
  Q = null;
}

/* ===== события ===== */
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  try {
    if (d.tab) { U.tab = d.tab; U.lesson = null; if (d.tab === 'lessons') { U.course = null; U.level = null } if (d.tab === 'rating' || d.tab === 'stats' || (d.tab === 'progress' && U.grp)) D.board = await API.board(U.period, isT() ? U.grp : null); render() }
    else if (d.th || d.thm) { applyTheme(d.th || TH.t, d.thm || TH.m); openTheme() }
    else if (d.thx != null) closeTheme();
    else if (b.id === 'thbtn' || d.gear) openTheme();
    else if (d.sec) { U.sec = d.sec; const v = visGroups(); if (v.length && !v.some(g => g.id === U.grp)) { U.grp = v[0].id; U.edit = null; await loadMembers(); D.tasks = await API.tasks(U.grp) } render() }
    else if (d.copy) { const txt = `Изучение арабского языка (нахв и сарф): ${location.origin + location.pathname}\nКод группы: ${d.copy}`; try { await navigator.clipboard.writeText(txt); toast('Приглашение скопировано') } catch (x) { toast('Код группы: ' + d.copy) } }
    else if (d.auth) { U.auth = d.auth; U.authErr = ''; render() }
    else if (d.google) await API.signInGoogle();
    else if (d.push) { try { if (d.push === 'on') { await pushOn(); toast('Уведомления включены — сейчас придёт пробное') } else { await pushOff(); toast('Уведомления выключены') } } catch (x) { toast(x.message || 'Не удалось изменить уведомления') } if (document.querySelector('.thov')) openTheme() }
    else if (d.open) { const [lv, n] = d.open.split(':').map(Number); await loadLevel(lv); U.course = LV(lv).c; U.level = lv; U.lesson = [lv, n]; render() }
    else if (d.course != null) { U.course = d.course || null; U.level = null; U.lesson = null; U.tab = 'lessons'; render() }
    else if (d.level != null) { U.level = +d.level || null; render() }
    else if (d.quiz) { if (d.locked) toast(`Сначала пройдите упражнения этого урока на ${PRACT}%`); else startQuiz(d.quiz) }
    else if (d.act === 'totest' || d.act === 'again') { $('ov').classList.remove('show'); render(); startQuiz(d.act === 'totest' ? 'test' : 'practice') }
    else if (d.daily) startDaily();
    else if (d.act === 'quick') startQuick();
    else if (d.act === 'goal') { U.goalEdit = !U.goalEdit; render() }
    else if (d.task) await startTask(d.task);
    else if (b.id === 'bell') await openInbox();
    else if (d.edit) { const [mode, id] = d.edit.split(':'); U.edit = U.edit?.id === id && U.edit.mode === mode ? null : { id, mode }; render() }
        else if (d.deltask) { if (b.dataset.sure) { await API.deleteTask(d.deltask); D.tasks = await API.tasks(U.grp); render() } else { b.dataset.sure = 1; b.textContent = 'Точно удалить?' } }
    else if (d.delmsg) { if (b.dataset.sure) { await API.deleteMessage(d.delmsg); D.sent = await API.sent(); render() } else { b.dataset.sure = 1; b.textContent = 'Точно удалить?' } }
    else if (d.goal) { await API.setGoal(+d.goal); D.me = await API.me(D.me.id); await refreshSrs(); U.goalEdit = false; render() }
    else if (d.o != null && Q && Q.ans == null) answer(+d.o);
    else if (d.bk != null && Q) bankTap(+d.bk);
    else if (d.pl != null && Q) pairTap('l', +d.pl);
    else if (d.pr != null && Q) pairTap('r', +d.pr);
    else if (d.sg != null && Q) sortTap(+d.sg);
    else if (d.cell != null && Q && Q.quiet) { Q.list[Q.at].cur = +d.cell; drawQ() }
    else if (d.lt != null && Q && Q.ans == null) { const q = Q.list[Q.at], j = +d.lt, k = q.sel.indexOf(j); if (k >= 0) q.sel.splice(k, 1); else if (q.sel.length < q.root.length) q.sel.push(j); drawQ() }
    else if (d.act === 'check' && Q) { const q = Q.list[Q.at]; Q.ans = rootOk(q); Q.first += q.rep ? 0 : 1; if (!q.rep) { if (Q.ans) Q.ok++; Q.log.push({ id: q.id, ok: Q.ans }) } if (!Q.ans && !q.rep) Q.list.push({ ...q, rep: true, sel: [] }); drawQ() }
    else if (d.card && Q) { const q = Q.list[Q.at]; if (d.card === 'show') { q.open = true; drawQ() } else { if (d.card === 'again' && !q.rep) Q.list.push({ ...q, rep: true, open: false }); if (Q.at + 1 < Q.list.length) { Q.at++; Q.ans = null; Q.pick = null; drawQ() } else finish() } }
    else if (d.period) { U.period = d.period; D.board = await API.board(U.period, isT() ? U.grp : null); render() }
    else if (d.plevel) { U.plevel = +d.plevel; render() }
    else if (d.grp) { U.grp = d.grp; U.edit = null; await loadMembers(); D.tasks = await API.tasks(U.grp); if (U.tab === 'progress') D.board = await API.board(U.period, U.grp); render() }
    else if (d.rm) { if (b.dataset.sure) { await API.removeMember(U.grp, d.rm); await loadMembers(); render() } else { b.dataset.sure = 1; b.textContent = 'Точно убрать?' } }
    else if (d.act === 'back') { U.lesson = null; U.tab = 'lessons'; render() }
    else if (d.act === 'next') { if (Q.quiet && Q.ans == null) commitQuiet(); if (Q.at + 1 < Q.list.length) { Q.at++; Q.ans = null; Q.pick = null; drawQ() } else finish() }
    else if (d.act === 'close' && Q?.kind === 'task') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '✓'; toast('Попытка одна. Нажмите ещё раз — результат будет засчитан как есть'); return } await finish() }
    else if (d.act === 'close') { if (Q && Q.at > 0 && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = '✓'; b.title = 'Нажмите ещё раз: результат не сохранится'; toast('Нажмите ещё раз, чтобы прервать — результат не сохранится'); return } Q = null; $('ov').classList.remove('show'); $('ov').innerHTML = ''; render() }
    else if (b.id === 'logout' || b.id === 'logout2') { try { const s = PUSH_OK && await pushSub(); if (s) await API.pushDrop(s.endpoint) } catch (x) { } await API.signOut(); Object.assign(D, { user: null, me: null, group: null, prog: [], srs: { due: [], dueN: 0, total: 0 }, plan: null, tasks: [], inbox: [], sent: [], members: [], groups: [] }); U.grp = null; U.edit = null; U.tab = 'home'; U.auth = 'login'; U.lesson = null; U.course = null; U.level = null; render() }
  } catch (x) { fail(x) }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  try {
    if (f.id === 'f-auth') { const em = $('a-email').value.trim(), pw = $('a-pass').value; if (U.auth === 'reg') await API.signUp($('a-name').value.trim(), em, pw); else await API.signIn(em, pw); U.authErr = ''; await boot() }
    if (f.id === 'f-forgot') { const em = $('a-email').value.trim(); await API.resetPassword(em); U.auth = 'login'; U.authErr = 'Письмо отправлено на ' + em + '. Откройте ссылку из письма.'; render() }
    if (f.id === 'f-newpass') { await API.setPassword($('np').value); U.recover = false; U.authErr = ''; history.replaceState(null, '', location.pathname + location.search); toast('Пароль изменён'); await boot() }
    if (f.id === 'f-name') { const had = (D.me?.full_name || '').trim().length >= 2; await API.setName($('nm').value); closeTheme(); await boot(); if (had) toast('Имя сохранено') }
    if (f.id === 'f-join') { await API.join($('jc').value); toast('Вы в группе!'); await boot() }
    if (f.id === 'f-rename') { await API.setStudentName(U.edit.id, $('rn').value); U.edit = null; await loadMembers(); toast('Имя изменено'); render() }
    if (f.id === 'f-task') {
      const num = id => parseInt($(id)?.value, 10), kind = f.dataset.kind, ex = kind === 'exam';
      const les = [...new Set([...f.querySelectorAll('input[name=les]:checked')].flatMap(x => x.value.split(',')))], stu = [...f.querySelectorAll('input[name=stu]:checked')].map(x => x.value);
      if (!les.length) throw new Error('Отметьте хотя бы один урок');
      const first = les.map(x => x.split('.').map(Number)).filter((x, _, a) => x[0] === a[0][0]);
      const t = { kind, group_id: U.grp, teacher_id: D.me.id, title: $('tt').value.trim(), level: first[0][0], lesson_from: Math.min(...first.map(x => x[1])), lesson_to: Math.max(...first.map(x => x[1])), lessons: les, n: num('tn'), minutes: ex ? num('tm') : null,
        open_from: new Date($('ts').value).toISOString(), due: new Date($('td').value).toISOString(), pass_pct: ex ? (num('tp') || 0) : 0, show_results: ex ? $('tsr').checked : true, students: stu.length ? stu : null };
      if (!(t.n >= 5 && t.n <= 60)) throw new Error('Вопросов: от 5 до 60');
      if (ex && !(t.minutes >= 3 && t.minutes <= 180)) throw new Error('Минут: от 3 до 180');
      if (!(t.pass_pct >= 0 && t.pass_pct <= 100)) throw new Error('Проходной балл: от 0 до 100');
      if (t.open_from >= t.due) throw new Error('Закрытие должно быть позже открытия');
      await API.createTask(t); D.tasks = await API.tasks(U.grp); toast(ex ? 'Экзамен создан' : 'Задано'); render();
    }
    if (f.id === 'f-msg') { const [kind, target] = $('mk').value.split(':'); await API.sendMessage(kind, target, $('mt').value, $('mb').value); D.sent = await API.sent(); toast('Отправлено'); render() }
    if (f.id === 'f-grp') { const g = await API.createGroup($('gn').value.trim(), D.me.id, $('gg').value); D.groups.push(g); U.grp = g.id; if (U.sec !== 'all' && g.gender !== U.sec) U.sec = 'all'; await loadMembers(); D.tasks = await API.tasks(U.grp); toast('Группа создана'); render() }
  } catch (x) { U.authErr = ({ 'Invalid login credentials': 'Неверная почта или пароль', 'Email not confirmed': 'Почта не подтверждена. Откройте ссылку из письма, которое мы прислали при регистрации.', 'User already registered': 'Эта почта уже зарегистрирована. Войдите или восстановите пароль.', 'New password should be different from the old password.': 'Новый пароль должен отличаться от старого.' })[x.message] || (/rate limit|security purposes/i.test(x.message) ? 'Слишком много попыток. Подождите минуту и повторите.' : x.message); if (['f-auth', 'f-forgot', 'f-newpass'].includes(f.id)) render(); else fail(x) }
});
document.addEventListener('change', async e => {
  const el = e.target;
  try {
    if (el.dataset.all) { el.closest('details').querySelectorAll('input[name=les]').forEach(x => x.checked = el.checked); return }
    if (el.id === 'g-sel') { U.grp = el.value; U.edit = null; await loadMembers(); D.tasks = await API.tasks(U.grp); render() }
    else if (el.dataset.mv && el.value) { await API.moveStudent(el.dataset.mv, el.value); await loadMembers(); toast('Ученик переведён'); render() }
  } catch (x) { fail(x) }
});
document.addEventListener('click', e => { if (e.target.classList?.contains('thov')) closeTheme() });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTheme() });
API.onRecovery(() => { U.recover = true; render() });
boot();
// кнопка «Войти через Google» появляется, только если этот способ входа включён в Supabase
API.providers().then(x => { U.google = !!x.google; if (U.google && !D.user) render() });
