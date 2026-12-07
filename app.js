/* Класс сарфа — приложение ученика и учителя.
   Движок: как у «Класса арабского» (группы с кодом, очки, рейтинг, панель учителя).
   Содержание уроков — content/level*.json. Если адрес Supabase не задан, работает демо-режим (данные в браузере). */
'use strict';
const CFG = { url: '', key: '' };   // ← заполнить после создания проекта Supabase
const DEMO = !CFG.url;
const LEVELS = [
  { n: 1, title: 'Основа: правильный глагол', book: '«باكورة التعريف»', file: 'content/level1.json' },
  { n: 2, title: 'Производные породы и имена', book: '«المفتاح في الصرف» аль-Джурджани', file: 'content/level2.json' },
  { n: 3, title: 'Слабые глаголы', book: '«مراح الأرواح»', file: 'content/level3.json' },
  { n: 4, title: 'Итоговый: весь сарф', book: '«شذا العرف» + «لامية الأفعال»', file: 'content/level4.json' },
];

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

/* ===== данные ===== */
const D = { user: null, me: null, group: null, prog: [], srs: [], dailyDone: false, content: {}, groups: [], members: [], mprog: [], board: [] };
const U = { tab: 'home', auth: 'login', authErr: '', level: 1, lesson: null, grp: null, period: 'week', plevel: 1 };

/* ===== сервер: Supabase или демо ===== */
const API = DEMO ? demoApi() : sbApi();
function sbApi() {
  const sb = supabase.createClient(CFG.url, CFG.key);
  const ok = r => { if (r.error) throw r.error; return r.data };
  return {
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user || null },
    async signUp(name, email, pass) { ok(await sb.auth.signUp({ email, password: pass, options: { data: { full_name: name } } })) },
    async signIn(email, pass) { ok(await sb.auth.signInWithPassword({ email, password: pass })) },
    async signOut() { await sb.auth.signOut() },
    async me(uid) { return ok(await sb.from('profiles').select('*').eq('id', uid).single()) },
    async setName(n) { ok(await sb.rpc('set_my_name', { p_name: n })) },
    async myGroup(uid) { const m = ok(await sb.from('group_members').select('group_id,groups(*)').eq('student_id', uid).maybeSingle()); return m?.groups || null },
    async join(code) { ok(await sb.rpc('join_group', { code })) },
    async progress(uid) { return ok(await sb.from('lesson_progress').select('*').eq('student_id', uid)) },
    async start(key) { return ok(await sb.rpc('quiz_start', { p_key: key })) },
    async submit(tok, kind, level, lesson, n, k, pass) { return ok(await sb.rpc('lesson_submit', { p_token: tok, p_kind: kind, p_level: level, p_lesson: lesson, p_n: n, p_ok: k, p_pass_pct: pass })) },
    async board(period, g) { return ok(await sb.rpc('group_board', { p_period: period, p_group: g || null })) },
    async groups(uid) { return ok(await sb.from('groups').select('*').eq('teacher_id', uid).is('archived_at', null).order('created_at')) },
    async createGroup(name, uid) { return ok(await sb.from('groups').insert({ name, teacher_id: uid }).select().single()) },
    async members(g) {
      const m = ok(await sb.from('group_members').select('student_id,joined_at,profiles(id,full_name,xp,streak,last_active)').eq('group_id', g));
      const ids = m.map(x => x.student_id);
      const p = ids.length ? ok(await sb.from('lesson_progress').select('*').in('student_id', ids)) : [];
      const dl = ids.length ? ok(await sb.from('daily_log').select('student_id').in('student_id', ids).eq('day', today())) : [];
      return { members: m.map(x => ({ ...x.profiles, joined_at: x.joined_at, daily_today: dl.some(y => y.student_id === x.student_id) })), prog: p };
    },
    async removeMember(g, sid) { ok(await sb.from('group_members').delete().eq('group_id', g).eq('student_id', sid)) },
    async srs(uid) { return ok(await sb.from('question_progress').select('qid,stage,interval_days,due,lapses').eq('student_id', uid)).map(r => ({ qid: r.qid, stage: r.stage, ivl: r.interval_days, due: r.due, lapses: r.lapses })) },
    async dailyDone(uid) { return ok(await sb.from('daily_log').select('day').eq('student_id', uid).eq('day', today())).length > 0 },
    async record(items) { ok(await sb.rpc('record_answers', { p_items: items })) },
    async setGoal(g) { ok(await sb.rpc('set_daily_goal', { p_goal: g })) },
    async daily(tok, items) { return ok(await sb.rpc('daily_submit', { p_token: tok, p_items: items })) },
  };
}
function demoApi() {
  const K = 'sarf_demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || null } catch (e) { return null } };
  let S = load() || { users: [], groups: [], members: [], prog: [], xp: [], sessions: [], cur: null };
  S.srs = S.srs || []; S.daily = S.daily || [];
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
    async me(id) { return pub(prof(id)) },
    async setName(n) { prof(uid()).full_name = n.trim(); save() },
    async myGroup(id) { const m = S.members.find(m => m.student_id === id); return m ? S.groups.find(g => g.id === m.group_id) : null },
    async join(code) {
      const g = S.groups.find(g => g.invite_code === code.trim().toUpperCase()); if (!g) throw new Error('Группа с таким кодом не найдена');
      S.members = S.members.filter(m => m.student_id !== uid()); S.members.push({ group_id: g.id, student_id: uid(), joined_at: new Date().toISOString() }); save();
    },
    async progress(id) { return S.prog.filter(p => p.student_id === id) },
    async start(key) { const t = rid(); S.sessions.push({ id: t, key, at: Date.now(), student_id: uid() }); save(); return t },
    async submit(tok, kind, level, lesson, n, k, pass) {
      const u = uid(), ref = level + '.' + lesson, s = S.sessions.find(x => x.id === tok && x.student_id === u && !x.used && x.key === kind + ':' + ref);
      if (!s) throw new Error('Сессия устарела. Начните заново'); s.used = true;
      if ((Date.now() - s.at) / 1000 < n * 1.5) { save(); throw new Error('Слишком быстро — ответы не засчитаны') }
      const sc = Math.round(k * 100 / n);
      let r = S.prog.find(p => p.student_id === u && p.level === level && p.lesson === lesson);
      if (!r) { r = { student_id: u, level, lesson, best: 0, passed: false, attempts: 0, practiced: 0 }; S.prog.push(r) }
      const was = r.passed; let got = 0;
      if (kind === 'practice') { r.practiced += k; const done = S.xp.filter(x => x.student_id === u && x.day === today() && x.source === 'practice' && x.ref === ref).reduce((a, x) => a + x.amount, 0); got = Math.min(k, Math.max(0, 30 - done)); grant(u, 'practice', ref, got) }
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
    async createGroup(name, id) { const g = { id: rid(), name, teacher_id: id, invite_code: rid().slice(0, 6).toUpperCase(), level: 1, created_at: new Date().toISOString() }; S.groups.push(g); save(); return g },
    async members(g) { const m = S.members.filter(x => x.group_id === g); return { members: m.map(x => ({ ...pub(prof(x.student_id)), joined_at: x.joined_at, daily_today: S.daily.some(y => y.student_id === x.student_id && y.day === today()) })), prog: S.prog.filter(p => m.some(x => x.student_id === p.student_id)) } },
    async removeMember(g, sid) { S.members = S.members.filter(m => !(m.group_id === g && m.student_id === sid)); save() },
    async srs(id) { return S.srs.filter(r => r.student_id === id) },
    async dailyDone(id) { return S.daily.some(x => x.student_id === id && x.day === today()) },
    async record(items) { record(uid(), items); save() },
    async setGoal(g) { if (!GOALS.includes(g)) throw new Error('Недопустимые данные'); prof(uid()).daily_goal = g; save() },
    async daily(tok, items) {
      const u = uid(), s = S.sessions.find(x => x.id === tok && x.student_id === u && !x.used && x.key === 'daily');
      if (!s) throw new Error('Сессия устарела. Начните заново'); s.used = true;
      if ((Date.now() - s.at) / 1000 < items.length * 1.5) { save(); throw new Error('Слишком быстро — ответы не засчитаны') }
      record(u, items); const d = today(); let got = 0, first = false;
      if (!S.daily.some(x => x.student_id === u && x.day === d)) { S.daily.push({ student_id: u, day: d, goal: prof(u).daily_goal || 15, n: items.length, ok: items.filter(i => i.ok).length }); first = true; got = 50; grant(u, 'norm', d, 50) }
      save(); return { xp: got, first };
    },
  };
}

/* ===== загрузка ===== */
const isT = () => D.me?.role === 'teacher';
async function loadLevel(n) {
  if (D.content[n]) return D.content[n];
  const L = LEVELS.find(l => l.n === n); if (!L?.file) return null;
  const r = await fetch(L.file + '?v=13'); D.content[n] = await r.json(); return D.content[n];
}
async function boot() {
  try {
    D.user = await API.session();
    if (!D.user) { render(); return }
    D.me = await API.me(D.user.id);
    for (const L of LEVELS) if (L.file) await loadLevel(L.n);
    if (isT()) { D.groups = await API.groups(D.me.id); if (!U.grp && D.groups[0]) U.grp = D.groups[0].id; if (U.grp) await loadMembers(); if (!['groups', 'progress', 'rating', 'lessons'].includes(U.tab)) U.tab = 'groups' }
    else { D.group = await API.myGroup(D.me.id); D.prog = await API.progress(D.me.id); D.srs = await API.srs(D.me.id); D.dailyDone = await API.dailyDone(D.me.id); if (D.group) D.board = await API.board(U.period) }
    $('me').textContent = D.me.full_name + (isT() ? ' · учитель' : ''); $('logout').hidden = false;
    render();
  } catch (e) { fail(e); $('app').innerHTML = '<div class="loading">Не удалось загрузить данные. Обновите страницу.</div>' }
}
async function loadMembers() { const r = await API.members(U.grp); D.members = r.members; D.mprog = r.prog }

/* ===== прогресс ===== */
const pr = (lv, n) => D.prog.find(p => p.level === lv && p.lesson === n);
const lastN = lv => D.content[lv]?.lessons.length || 0;
const opened = (lv, n) => isT() || (n === 1 ? (lv === 1 || !!pr(lv - 1, lastN(lv - 1))?.passed) : !!pr(lv, n - 1)?.passed);
function nextLesson() { for (const L of LEVELS) { const c = D.content[L.n]; if (!c) continue; const l = c.lessons.find(l => !pr(L.n, l.n)?.passed && opened(L.n, l.n)); if (l) return { lv: L.n, ...l } } return null }
function curLevel() { const nx = nextLesson(); return nx ? nx.lv : Math.max(...LEVELS.filter(L => D.content[L.n]).map(L => L.n)) }

/* ===== повторение дня ===== */
let QIDX = null;
function qIndex() { if (!QIDX) { QIDX = new Map(); for (const L of LEVELS) for (const l of (D.content[L.n]?.lessons || [])) for (const q of l.questions) QIDX.set(q.id, q) } return QIDX }
function dailyPlan() {
  const goal = D.me.daily_goal || 15, d = today(), idx = qIndex();
  const due = D.srs.filter(r => r.due <= d && idx.has(r.qid)).sort((a, b) => b.lapses - a.lapses || (a.due < b.due ? -1 : 1));
  const seen = new Set(D.srs.map(r => r.qid)); let fresh = [];
  for (const p of D.prog) if (p.passed || p.practiced) { const l = D.content[p.level]?.lessons.find(x => x.n === p.lesson); if (l && !l.review) fresh = fresh.concat(l.questions.filter(q => !seen.has(q.id))) }
  const list = due.slice(0, goal).map(r => idx.get(r.qid)).concat(shuf(fresh)).slice(0, goal);
  return { goal, due: due.length, list };
}
function dailyCard() {
  const pl = dailyPlan(), g = pl.goal;
  const goals = GOALS.map(x => `<button class="chip ${x === g ? 'on' : ''}" data-goal="${x}">${x}</button>`).join('');
  const body = pl.list.length < 3 ? '<p class="mut">Пройдите упражнения первого урока — и здесь появится ежедневное повторение.</p>'
    : `<p class="mut" style="margin:.2em 0 12px">${D.dailyDone ? 'Норма на сегодня выполнена ✓ Можно повторить ещё.' : 'Вопросы из пройденного: сначала те, где были ошибки и подошёл срок.'} К повторению сегодня: <b>${pl.due}</b>.</p>
       <button class="btn ${D.dailyDone ? 'alt' : ''}" data-daily="1">${D.dailyDone ? 'Повторить ещё' : 'Начать'} · ${plural(pl.list.length, 'вопрос', 'вопроса', 'вопросов')}</button>`;
  return `<div class="card" style="margin-top:16px"><h3>Повторение дня ${D.dailyDone ? '<span class="tag ok">✓ +50</span>' : ''}</h3>${body}
    <div class="row" style="margin-top:12px;align-items:center"><span class="mut small">Норма в день:</span>${goals}</div></div>`;
}

/* ===== экраны ===== */
const NAV = { st: [['home', 'Главная'], ['lessons', 'Уроки'], ['rating', 'Рейтинг']], te: [['groups', 'Группы'], ['progress', 'Прогресс'], ['rating', 'Рейтинг'], ['lessons', 'Уроки']] };
function nav() { $('nav').innerHTML = NAV[isT() ? 'te' : 'st'].map(([k, t]) => `<button data-tab="${k}" class="${U.tab === k ? 'on' : ''}">${t}</button>`).join('') }
function render() {
  $('demo').hidden = !DEMO;
  if (!D.user) { $('nav').innerHTML = ''; $('me').textContent = ''; $('logout').hidden = true; $('app').innerHTML = authView(); return }
  if (!D.me) { $('app').innerHTML = '<div class="loading">Загрузка…</div>'; return }
  if ((D.me.full_name || '').trim().length < 2) { $('nav').innerHTML = ''; $('app').innerHTML = nameView(); return }
  if (!isT() && !D.group) { $('nav').innerHTML = ''; $('app').innerHTML = joinView(); return }
  nav(); document.body.classList.toggle('wide', isT() && U.tab === 'progress');
  $('app').innerHTML = (U.lesson ? lessonView() : (V[U.tab] || V.home)());
  window.scrollTo(0, 0);
}
function authView() {
  const reg = U.auth === 'reg';
  return `<div class="auth"><div class="cover"><div class="ar big">عِلْمُ الصَّرْفِ</div><p>Класс сарфа — морфология арабского языка в четыре уровня</p></div>
  <div class="row" style="margin-bottom:12px"><button class="chip ${reg ? '' : 'on'}" data-auth="login">Вход</button><button class="chip ${reg ? 'on' : ''}" data-auth="reg">Регистрация</button></div>
  <form class="form card" id="f-auth">
   ${reg ? '<div><label for="a-name">Имя и фамилия</label><input type="text" id="a-name" required autocomplete="name"></div>' : ''}
   <div><label for="a-email">Почта</label><input type="email" id="a-email" required autocomplete="email"></div>
   <div><label for="a-pass">Пароль${reg ? ' (не меньше 6 символов)' : ''}</label><input type="password" id="a-pass" minlength="6" required autocomplete="${reg ? 'new-password' : 'current-password'}"></div>
   <div class="err">${esc(U.authErr)}</div><button class="btn" type="submit">${reg ? 'Зарегистрироваться' : 'Войти'}</button></form>
   ${DEMO ? '<p class="mut small" style="text-align:center">Демо: первый зарегистрированный становится учителем.</p>' : ''}</div>`;
}
const nameView = () => `<div class="auth"><form class="form card" id="f-name"><h3>Как вас зовут?</h3><div><label for="nm">Имя и фамилия</label><input type="text" id="nm" required></div><button class="btn">Сохранить</button></form></div>`;
const joinView = () => `<div class="auth"><div class="cover"><div class="ar big">أَهْلًا وَسَهْلًا</div><p>Чтобы начать, вступите в группу по коду от учителя</p></div><form class="form card" id="f-join"><div><label for="jc">Код группы</label><input type="text" id="jc" required autocomplete="off" style="text-transform:uppercase;letter-spacing:.1em"></div><button class="btn">Вступить</button></form></div>`;

const V = {
  home() {
    const lv = curLevel(), c = D.content[lv], nx = nextLesson(), done = D.prog.filter(p => p.level === lv && p.passed).length, tot = c?.lessons.length || 1;
    const me = D.board.slice().sort((a, b) => b.xp - a.xp), pos = me.findIndex(x => x.id === D.me.id) + 1;
    return `<section class="cover"><div><div class="mut" style="color:#fff;opacity:.85;font-weight:700">${esc(D.group.name)}</div><h1 style="margin:.2em 0">Уровень ${lv} · ${Math.round(done / tot * 100)}%</h1>
     <div class="stat"><div><b>${D.me.xp}</b>очков · ранг ${Math.floor(D.me.xp / 200) + 1}</div><div><b>${D.me.streak || 0}</b>дней подряд</div><div><b>${done}/${tot}</b>уроков</div></div></div>
     <div class="ar big" style="text-align:center">فَعَلَ يَفْعُلُ</div></section>
     ${nx ? `<div class="card" style="margin-top:16px"><div class="mut small">Следующий урок · уровень ${nx.lv}</div><h3 style="margin:.2em 0">${nx.n}. ${arw(nx.title)}</h3><p class="mut" style="margin:.2em 0 12px">${arw(nx.goal)}</p><button class="btn" data-open="${nx.lv}:${nx.n}">Открыть урок</button></div>`
      : `<div class="card" style="margin-top:16px"><h3>Все готовые уровни пройдены! 🎉</h3><p class="mut">Следующий уровень появится здесь, как только будет готов.</p></div>`}
     ${dailyCard()}
     <div class="card" style="margin-top:16px"><h3>Рейтинг группы за неделю</h3>${boardList(me.slice(0, 5))}${pos > 5 ? `<p class="mut small">Ваше место: ${pos}</p>` : ''}</div>`;
  },
  lessons() {
    return LEVELS.map(L => {
      const c = D.content[L.n];
      if (!c) return `<div class="les"><h2>Уровень ${L.n}. ${esc(L.title)}</h2><p class="mut small">${arw(L.book)} · готовится</p></div>`;
      return `<div class="les"><h2>Уровень ${L.n}. ${esc(L.title)}</h2><p class="mut small">${arw(L.book)}</p>` + c.lessons.map(l => {
        const p = pr(L.n, l.n), op = opened(L.n, l.n);
        const st = p?.passed ? `<span class="tag ok">✓ ${p.best}%</span>` : p?.attempts ? `<span class="tag late">${p.best}%</span>` : op ? '' : '🔒';
        return `<button class="li" ${op ? `data-open="${L.n}:${l.n}"` : 'disabled style="opacity:.55"'}><span><span class="mut" style="margin-right:8px">${l.n}</span>${arw(l.title)}${l.review ? ' <span class="tag">проверка</span>' : ''}</span><span>${st}</span></button>`
      }).join('') + '</div>'
    }).join('');
  },
  rating() {
    const tabs = ['day', 'week', 'all'].map(p => `<button class="chip ${U.period === p ? 'on' : ''}" data-period="${p}">${{ day: 'Сегодня', week: 'Неделя', all: 'Всё время' }[p]}</button>`).join('');
    const sel = isT() ? groupSel() : '';
    return `<h2>Рейтинг</h2>${sel}<div class="row" style="margin:10px 0">${tabs}</div><div class="card">${boardList(D.board.slice().sort((a, b) => b.xp - a.xp))}</div>`;
  },
  groups() {
    return `<h2>Группы</h2><div class="list">${D.groups.map(g => `<div class="item"><div class="grow"><b>${esc(g.name)}</b><div class="mut small">Код для вступления: <b class="code" style="letter-spacing:.12em">${esc(g.invite_code)}</b></div></div><button class="chip ${U.grp === g.id ? 'on' : ''}" data-grp="${g.id}">${U.grp === g.id ? 'Выбрана' : 'Выбрать'}</button></div>`).join('') || '<p class="mut">Групп пока нет.</p>'}</div>
     <form class="form card" id="f-grp" style="margin-top:16px"><h3>Новая группа</h3><div><label for="gn">Название</label><input type="text" id="gn" required placeholder="Например: Сарф · мужской класс"></div><button class="btn">Создать</button></form>
     ${U.grp ? `<h3 style="margin-top:22px">Ученики (${D.members.length})</h3><div class="list">${D.members.map(m => `<div class="item"><div class="grow"><b>${esc(m.full_name)}</b><div class="mut small">${m.xp} очков · ${D.mprog.filter(p => p.student_id === m.id && p.passed).length} уроков пройдено · серия ${m.streak || 0} · норма сегодня ${m.daily_today ? '✓' : '—'} · был(а) ${m.last_active || '—'}</div></div><button class="btn sm del" data-rm="${m.id}">Убрать</button></div>`).join('') || '<p class="mut">Пока никто не вступил. Отправьте ученикам код группы.</p>'}</div>` : ''}`;
  },
  progress() {
    const lv = U.plevel, c = D.content[lv]; if (!U.grp) return '<p class="mut">Сначала создайте группу.</p>';
    const ls = c.lessons;
    const cell = (sid, n) => { const p = D.mprog.find(x => x.student_id === sid && x.level === lv && x.lesson === n); if (!p) return '<td class="n mut">·</td>';
      const col = p.passed ? 'var(--ok)' : p.attempts ? 'var(--cor)' : 'var(--mut)'; return `<td class="n" title="попыток: ${p.attempts}, решено в упражнениях: ${p.practiced}" style="color:${col};font-weight:700">${p.attempts ? p.best + (p.passed ? '✓' : '') : '✎'}</td>` };
    return `<h2>Прогресс · уровень ${lv}</h2>${groupSel()}<div class="row" style="margin:8px 0">${LEVELS.filter(L => D.content[L.n]).map(L => `<button class="chip ${lv === L.n ? 'on' : ''}" data-plevel="${L.n}">Уровень ${L.n}</button>`).join('')}</div><p class="mut small">✓ — тест урока пройден (≥ ${c.pass_pct}%), число — лучший результат теста, ✎ — решал только упражнения. Наведите на ячейку, чтобы увидеть попытки.</p>
     <div class="card scroll"><table><thead><tr><th>Ученик</th><th>Очки</th><th>Серия</th>${ls.map(l => `<th title="${esc(l.title)}">${l.n}</th>`).join('')}</tr></thead><tbody>
     ${D.members.map(m => `<tr><td><b>${esc(m.full_name)}</b><div class="mut small">был(а) ${m.last_active || '—'}</div></td><td class="n">${m.xp}</td><td class="n">${m.streak || 0}</td>${ls.map(l => cell(m.id, l.n)).join('')}</tr>`).join('') || `<tr><td colspan="${ls.length + 3}" class="mut">В группе пока нет учеников.</td></tr>`}</tbody></table></div>`;
  },
};
const groupSel = () => D.groups.length > 1 ? `<div class="row">${D.groups.map(g => `<button class="chip ${U.grp === g.id ? 'on' : ''}" data-grp="${g.id}">${esc(g.name)}</button>`).join('')}</div>` : '';
const boardList = rows => rows.length ? `<div class="list">${rows.map((r, i) => `<div class="item" style="${r.id === D.me.id ? 'border-color:var(--ind)' : ''}"><b style="width:24px">${i + 1}</b><div class="grow">${esc(r.full_name)}<div class="mut small">${plural(r.passed, 'урок пройден', 'урока пройдено', 'уроков пройдено')}</div></div><b>${r.xp}</b></div>`).join('')}</div>` : '<p class="mut">Пока пусто.</p>';

function lessonView() {
  const [lv, n] = U.lesson, c = D.content[lv], l = c.lessons.find(x => x.n === n), p = pr(lv, n);
  const tables = (l.tables || []).map(t => `<div class="card scroll" style="margin-top:14px"><h3>${arw(t.title)}</h3><table><thead><tr>${t.head.map(h => `<th>${arw(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(x => `<td class="${isAr(x) ? 'ar tcell' : ''}">${isAr(x) ? esc(x) : arw(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('');
  const ayat = (l.ayat || []).length ? `<div class="card" style="margin-top:14px"><h3>Из Корана <span class="mut small" style="font-weight:600">· чтение Хафса от Асыма</span></h3>${l.ayat.map(a => `<div class="ayah"><div class="ar">﴿${esc(a.text)}﴾</div><div class="mut small">${esc(a.sura)} (${a.sura_no}), ${a.ayah} · смысл: «${esc(a.meaning)}»</div><div class="small"><b>${arw(a.note)}</b></div></div>`).join('')}</div>` : '';
  const vhead = v => v.source.includes('لامية') ? 'Из «Ламийи» <span class="mut small" style="font-weight:600">· дополнительно, без заучивания</span>' : v.source.includes('شذا') ? 'Из «Шазы»' : v.source.includes('المفتاح') ? 'Из «Мифтаха»' : v.source.includes('مراح') ? 'Из «Мараха»' : 'Из «Бакуры»';
  const vs = [].concat(l.verses || []).map(v => `<div class="card" style="margin-top:14px"><h3>${vhead(v)}</h3>${v.lines.map(x => `<div class="ar verse">${esc(x.replace(' ... ', ' ۞ '))}</div>`).join('')}<p class="mut small">${arw(v.note)}<br>${arw(v.source)}</p></div>`).join('');
  const sharh = (l.sharh || []).length ? `<div class="card" style="margin-top:14px"><h3>Шарх урока</h3>${l.sharh.map((x, i) => `<details class="sh"${i === 0 ? ' open' : ''}><summary>${arw(x.title)}</summary>${x.matn.map(m => `<div class="ar verse">${esc(m.replace(' ... ', ' ۞ '))}</div>`).join('')}${x.body.map(t => `<p>${arw(t)}</p>`).join('')}${x.src ? `<p class="mut small">${arw(x.src)}</p>` : ''}</details>`).join('')}</div>` : '';
  const need = l.test_n, pass = c.pass_pct;
  return `<button class="chip" data-act="back">← Уроки</button>
   <h1 style="margin:.4em 0 .1em">${n}. ${arw(l.title)}</h1><p class="mut" style="margin:0">${arw(l.goal)}</p>
   ${p ? `<p>${p.passed ? `<span class="tag ok">Пройден · лучший результат ${p.best}%</span>` : p.attempts ? `<span class="tag late">Лучший результат ${p.best}% · нужно ${pass}%</span>` : ''}</p>` : ''}
   <div class="card" style="margin-top:14px">${l.theory.map(t => `<p>${arw(t)}</p>`).join('')}</div>${sharh}${tables}${vs}${ayat}
   <div class="card sticky-act" style="margin-top:14px"><div class="row" style="gap:10px">
    ${l.final ? '' : `<button class="btn alt" data-quiz="practice">Упражнения · ${Math.min(20, l.questions.length)} вопросов</button>`}
    <button class="btn" data-quiz="test">${l.final ? 'Экзамен' : 'Тест'} · ${need} вопросов</button></div>
    <p class="mut small" style="margin:.6em 0 0">Тест открывает следующий урок при ${pass}% верных. Упражнения: 1 очко за верный ответ (до 30 в день на урок), тест: 2 очка за ответ раз в день, +50 за первое прохождение.</p></div>`;
}

/* ===== тест и упражнения ===== */
let Q = null;
async function startQuiz(kind) {
  const [lv, n] = U.lesson, l = D.content[lv].lessons.find(x => x.n === n);
  const mix = n => { const sh = shuf(l.questions.filter(x => x.kind === 'sharh')).slice(0, Math.round(n / 4)); return shuf(sh.concat(shuf(l.questions.filter(x => x.kind !== 'sharh')).slice(0, n - sh.length))); };
  const pick = l.review ? mix(kind === 'test' ? l.test_n : 20) : shuf(l.questions).slice(0, kind === 'test' ? l.test_n : 20);
  Q = { kind, lv, n, list: pick.map(q => ({ ...q, order: shuf(q.options.map((_, i) => i)) })), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], tok: isT() ? Promise.resolve(null) : API.start(`${kind}:${lv}.${n}`).catch(e => { fail(e); return null }) };
  $('ov').classList.add('show'); drawQ();
}
async function startDaily() {
  const pl = dailyPlan(); if (pl.list.length < 3) return;
  Q = { kind: 'daily', lv: null, n: null, list: pl.list.map(q => ({ ...q, order: shuf(q.options.map((_, i) => i)) })), at: 0, ok: 0, first: 0, ans: null, pick: null, log: [], tok: API.start('daily').catch(e => { fail(e); return null }) };
  $('ov').classList.add('show'); drawQ();
}
function drawQ() {
  const q = Q.list[Q.at];
  const opts = q.order.map(i => `<button class="opt ${isAr(q.options[i]) ? 'ar' : ''}" data-o="${i}">${isAr(q.options[i]) ? esc(q.options[i]) : arw(q.options[i])}</button>`).join('');
  let fb = '';
  if (Q.ans != null) fb = `<div class="fbbox ${Q.ans ? 'g' : 'w'}">${Q.ans ? 'Верно!' : 'Правильный ответ:'}${Q.ans ? '' : `<div>${isAr(q.options[q.answer]) ? `<span class="ar">${esc(q.options[q.answer])}</span>` : arw(q.options[q.answer])}</div>`}${q.explain ? `<div class="small" style="font-weight:400;margin-top:6px">${arw(q.explain)}</div>` : ''}</div><button class="btn" style="width:100%" data-act="next">${Q.at + 1 < Q.list.length ? 'Дальше' : 'Завершить'}</button>`;
  $('ov').innerHTML = `<div class="qz"><div class="qtop"><button class="x" data-act="close" aria-label="Закрыть">×</button><div class="prog"><i style="width:${Q.at / Q.list.length * 100}%"></i></div><span class="small mut">${Q.at + 1}/${Q.list.length}</span></div>
   <div class="qask">${arw(q.prompt)}</div>${q.ar ? `<div class="ar qbig">${esc(q.ar)}</div>` : ''}<div class="opts">${opts}</div><div class="fb">${fb}</div></div>`;
  if (Q.ans != null) document.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (+b.dataset.o === q.answer) b.classList.add('good'); else if (+b.dataset.o === Q.pick) b.classList.add('wrong') });
}
function answer(i) {
  const q = Q.list[Q.at]; Q.pick = i; Q.ans = i === q.answer;
  if (!q.rep) { Q.first++; if (Q.ans) Q.ok++; Q.log.push({ id: q.id, ok: Q.ans }) }
  if (!Q.ans && Q.kind !== 'test' && !q.rep) Q.list.push({ ...q, rep: true, order: shuf(q.order) });   // ошибку повторить в конце
  drawQ();
}
async function finishDaily() {
  const total = Q.first, k = Q.ok, sc = Math.round(k / total * 100), log = Q.log;
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>'; let r = null;
  try { const tok = await Q.tok; if (!tok) throw new Error('Нет связи с сервером. Пройдите ещё раз'); r = await API.daily(tok, log); D.srs = await API.srs(D.me.id); D.dailyDone = await API.dailyDone(D.me.id); D.me = await API.me(D.me.id); D.board = await API.board(U.period) } catch (e) { fail(e) }
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">${r?.first ? 'Норма дня выполнена!' : 'Повторение завершено'}</div><div class="score">${sc}%</div><p>${k} из ${total} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p><p class="mut">Ошибки вернутся завтра, верные ответы — через несколько дней.</p><button class="btn" data-act="close">Готово</button></div></div>`;
  Q = null;
}
async function finish() {
  if (Q.kind === 'daily') return finishDaily();
  const { kind, lv, n } = Q, total = Q.first, k = Q.ok, sc = Math.round(k / total * 100), pass = D.content[lv].pass_pct, log = Q.log;
  $('ov').innerHTML = '<div class="qz"><div class="loading">Сохраняем результат…</div></div>';
  let r = null;
  if (!isT()) try { const tok = await Q.tok; if (!tok) throw new Error('Нет связи с сервером. Пройдите ещё раз'); r = await API.submit(tok, kind, lv, n, total, k, pass); await API.record(log).catch(() => {}); D.srs = await API.srs(D.me.id); D.prog = await API.progress(D.me.id); D.me = await API.me(D.me.id); D.board = await API.board(U.period) } catch (e) { fail(e) }
  const passed = kind === 'test' && sc >= pass;
  $('ov').innerHTML = `<div class="qz"><div class="res"><div class="mut" style="font-weight:700">${kind === 'test' ? (passed ? 'Тест пройден!' : 'Пока не хватает до ' + pass + '%') : sc >= 90 ? 'Отличная работа!' : sc >= 60 ? 'Хороший результат' : 'Стоит повторить'}</div>
   <div class="score">${sc}%</div><p>${k} из ${total} верно${r?.xp ? ` · <b>+${r.xp} очков</b>` : ''}</p>${r?.first_pass ? '<p><span class="tag ok">Следующий урок открыт</span></p>' : ''}
   ${kind === 'test' && !passed ? '<p class="mut">Порешайте упражнения урока и попробуйте снова.</p>' : ''}<button class="btn" data-act="close">Готово</button></div></div>`;
  Q = null;
}

/* ===== события ===== */
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  try {
    if (d.tab) { U.tab = d.tab; U.lesson = null; if (d.tab === 'rating') D.board = await API.board(U.period, isT() ? U.grp : null); render() }
    else if (d.auth) { U.auth = d.auth; U.authErr = ''; render() }
    else if (d.open) { const [lv, n] = d.open.split(':').map(Number); await loadLevel(lv); U.lesson = [lv, n]; render() }
    else if (d.quiz) startQuiz(d.quiz);
    else if (d.daily) startDaily();
    else if (d.goal) { await API.setGoal(+d.goal); D.me = await API.me(D.me.id); render() }
    else if (d.o != null && Q && Q.ans == null) answer(+d.o);
    else if (d.period) { U.period = d.period; D.board = await API.board(U.period, isT() ? U.grp : null); render() }
    else if (d.plevel) { U.plevel = +d.plevel; render() }
    else if (d.grp) { U.grp = d.grp; await loadMembers(); if (U.tab === 'rating') D.board = await API.board(U.period, U.grp); render() }
    else if (d.rm) { if (b.dataset.sure) { await API.removeMember(U.grp, d.rm); await loadMembers(); render() } else { b.dataset.sure = 1; b.textContent = 'Точно убрать?' } }
    else if (d.act === 'back') { U.lesson = null; U.tab = 'lessons'; render() }
    else if (d.act === 'next') { if (Q.at + 1 < Q.list.length) { Q.at++; Q.ans = null; Q.pick = null; drawQ() } else finish() }
    else if (d.act === 'close') { if (Q && Q.at > 0 && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = '✓'; b.title = 'Нажмите ещё раз: результат не сохранится'; toast('Нажмите ещё раз, чтобы прервать — результат не сохранится'); return } Q = null; $('ov').classList.remove('show'); $('ov').innerHTML = ''; render() }
    else if (b.id === 'logout') { await API.signOut(); Object.assign(D, { user: null, me: null, group: null, prog: [] }); U.tab = 'home'; U.auth = 'login'; U.lesson = null; render() }
  } catch (x) { fail(x) }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  try {
    if (f.id === 'f-auth') { const em = $('a-email').value.trim(), pw = $('a-pass').value; if (U.auth === 'reg') await API.signUp($('a-name').value.trim(), em, pw); else await API.signIn(em, pw); U.authErr = ''; await boot() }
    if (f.id === 'f-name') { await API.setName($('nm').value); await boot() }
    if (f.id === 'f-join') { await API.join($('jc').value); toast('Вы в группе!'); await boot() }
    if (f.id === 'f-grp') { const g = await API.createGroup($('gn').value.trim(), D.me.id); D.groups.push(g); U.grp = g.id; await loadMembers(); render() }
  } catch (x) { U.authErr = x.message === 'Invalid login credentials' ? 'Неверная почта или пароль' : x.message; if (f.id === 'f-auth') render(); else fail(x) }
});
boot();
