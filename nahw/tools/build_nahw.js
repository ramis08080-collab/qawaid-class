// Сборка nahw/content/level1.json, level2.json, level3.json из исходных модулей уроков (tools/src/levelN/*.js).
// Запуск: node nahw/tools/build_nahw.js   (из корня репозитория или из любой папки)
// Формат — как content/level1.json курса сарфа: уроки, теория, шарх, вопросы с постоянными id,
// контрольные (review) и итоговый экзамен (final). Дополнительные поля описаны в nahw/README.md.
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, '..', 'content');

// Детерминированный генератор случайных чисел — выбор вопросов для контрольных не меняется от сборки к сборке.
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const AYA_RX = /﴿([^﴾]+)﴾\s*\(([^,()]+?),\s*(\d+):(\d+)(?:[–-]\d+)?\)/g;
function ayatOf(texts) {
  const seen = new Set(), out = [];
  for (const t of texts) {
    if (typeof t !== 'string') continue;
    for (const m of t.matchAll(AYA_RX)) {
      const key = m[3] + ':' + m[4] + ':' + m[1];
      if (seen.has(key)) continue; seen.add(key);
      out.push({ text: m[1].trim(), sura: m[2].trim(), sura_no: +m[3], ayah: +m[4], meaning: '', note: '' });
    }
  }
  return out;
}
const flat = (x) => Array.isArray(x) ? x.flatMap(flat) : (x && typeof x === 'object') ? Object.values(x).flatMap(flat) : [x];

function goalOf(l) {
  const k = (l.explain || []).find((t) => /^Коротко\./.test(t));
  let g = k ? k.replace(/^Коротко\.\s*/, '') : (l.sense || l.title);
  const m = g.match(/^(.{20,220}?[.!?])(\s|$)/);
  return m ? m[1] : g.slice(0, 220);
}

function kindOf(q, M) {
  if (/^Иъраб\./.test(q.q)) return 'iarab';
  if (q.src === M || /^матн/.test(q.src)) return 'matn';
  if (q.src === 'составлено') return 'own';
  return 'sharh';
}

// Четвёртый (неверный) вариант для вопросов уровней 1–2, где их было три: src/opt4/levelN.json, ключ — id вопроса.
// Добавляется только в конец списка, поэтому индекс ответа и порядок прежних вариантов не меняются.
const OPT4 = {};
for (const lv of [1, 2]) {
  const f = path.join(SRC, 'opt4', `level${lv}.json`);
  if (fs.existsSync(f)) Object.assign(OPT4, JSON.parse(fs.readFileSync(f, 'utf8')));
}
function withOpt4(o, id) {
  const extra = OPT4[id];
  if (!extra || o.length !== 3) return o.slice();
  if (o.includes(extra)) throw new Error('opt4 duplicates an option: ' + id);
  return o.concat([extra]);
}

function convQ(q, id, M) {
  return {
    kind: kindOf(q, M), prompt: q.q, ar: '', options: withOpt4(q.o, id), answer: q.c,
    explain: q.e || ('Источник: ' + q.src + '.'), src: q.src, id,
  };
}

// Один урок исходного формата -> урок формата приложения.
function convLesson(l, key, unit, M, deepSrc, level) {
  const main = l.quiz.filter((q) => !q.deep), deep = l.quiz.filter((q) => q.deep);
  const matn = l.noMatn ? [] : (Array.isArray(l.matn) ? l.matn : String(l.matn || '').split('\n')).filter(Boolean);
  const sharh = [];
  if (matn.length || l.sense) sharh.push({ title: level === 3 ? 'Байты и смысл' : 'Матн и смысл', matn, src: M, body: l.sense ? ['Смысл: ' + l.sense] : [] });
  if ((l.deep || []).length) sharh.push({ title: 'Углублённо', matn: [], src: deepSrc, body: l.deep.slice() });
  return {
    key, n: 0, title: l.title, goal: goalOf(l),
    theory: (l.explain || []).slice(),
    tables: [], ayat: ayatOf(flat([l.explain, l.examples, l.terms])), verses: null,
    sharh, review: false, final: false, test_n: 10,
    questions: main.map((q, i) => convQ(q, `n${level}.${key}.${i + 1}`, M)),
    deep_questions: deep.map((q, i) => Object.assign(convQ(q, `n${level}.${key}.d${i + 1}`, M), { deep: true })),
    terms: (l.terms || []).map(([ar, ru]) => ({ ar, ru })),
    examples: (l.examples || []).map(([label, ar]) => ({ label, ar })),
    written: l.written ? { ar: l.written.ar, ru: l.written.ru } : null,
    unit, meta: { pages: l.pages || null },
  };
}

function reviewLesson(title, goal, pool, count, testN, idBase, seed, final) {
  const r = rng(seed);
  const picked = shuffle(pool, r).slice(0, Math.min(count, pool.length));
  return {
    key: idBase, n: 0, title, goal, theory: [goal], tables: [], ayat: [], verses: null, sharh: [],
    review: true, final: !!final, test_n: Math.min(testN, picked.length),
    questions: picked.map((q, i) => Object.assign({}, q, { id: `${idBase}.${i + 1}`, ref: q.id })),
    deep_questions: [], terms: [], examples: [], written: null, unit: null, meta: { pages: null },
  };
}

// units: [{label, lessons:[...converted]}]; reviews после каждых `every` единиц.
function assemble(level, head, units, every, seedBase) {
  const lessons = []; let k = 0, from = 1, pool = [], all = [], unitsSince = 0;
  const push = (l) => { l.n = lessons.length + 1; lessons.push(l); };
  units.forEach((u, ui) => {
    u.lessons.forEach((l) => { push(l); pool = pool.concat(l.questions); all = all.concat(l.questions); });
    unitsSince++;
    const last = ui === units.length - 1;
    if (unitsSince === every && !last) {
      k++;
      const to = lessons.length;
      push(reviewLesson(`Повторение и контрольная ${k}`, `Проверка по урокам ${from}–${to}: ${u.reviewLabel || ''}`.replace(/: $/, '.'), pool, 40, 20, `n${level}.r${k}`, seedBase + k, false));
      from = lessons.length + 1; pool = []; unitsSince = 0;
    }
  });
  if (pool.length) {
    k++;
    const to = lessons.length;
    push(reviewLesson(`Повторение и контрольная ${k}`, `Проверка по урокам ${from}–${to}.`, pool, 40, 20, `n${level}.r${k}`, seedBase + k, false));
  }
  push(reviewLesson(head.finalTitle, head.finalGoal, all, 80, 40, `n${level}.ex`, seedBase + 999, true));
  for (const L of lessons) if (L.questions.length < L.test_n) throw new Error(`level ${level} lesson ${L.n}: ${L.questions.length} < ${L.test_n}`);
  const ids = new Set();
  for (const L of lessons) for (const q of L.questions.concat(L.deep_questions)) { if (ids.has(q.id)) throw new Error('dup id ' + q.id); ids.add(q.id); }
  return Object.assign({ course: 'nahw', level, title: head.title, pass_pct: 85, test_n: 10, sources: head.sources, book: head.book, howto: head.howto, review_notes: head.notes }, { lessons });
}

const req = (lv, f) => require(path.join(SRC, 'level' + lv, f));

// ---------- Уровень 1: «аль-Аджуррумия» ----------
function level1() {
  const parts = ['1', '2', '3a', '3b', '3c', '4', '5a', '5b', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16'];
  const M = 'матн «аль-Аджуррумия»';
  const notes = [], units = [];
  let howto = null;
  for (const p of parts) {
    const d = req(1, `sharh${p}.js`);
    howto = howto || d.howto;
    const bab = d.subtitle.replace(/\s*—.*$/, '');
    (d.review || []).forEach((t) => notes.push(`[${bab}] ${t}`));
    units.push({ label: bab, reviewLabel: bab, lessons: d.lessons.map((l) => convLesson(l, `b${p}.${l.n}`, bab, M, 'классические книги по грамматике (с томом и страницей по «Шамиле»)', 1)) });
  }
  return assemble(1, {
    title: 'Уровень 1. «аль-Аджуррумия»', book: '«аль-Мукаддима аль-аджуррумийя» Ибн Аджуррума (ум. 723 х.)',
    sources: ['Матн: Ибн Аджуррум, «аль-Аджуррумия» («Шамиля», № 11371)', 'Объяснение написано заново («Шарх аль-Аджуррумия»); доводы — из классических книг по грамматике с томом и страницей по «Шамиле»', 'Аяты: Шамиля, чтение Хафса'],
    howto, notes, finalTitle: 'Итоговый экзамен уровня 1', finalGoal: '40 вопросов по всему уровню 1.',
  }, units, 2, 1100);
}

// ---------- Уровень 2: «Катр ан-нада» ----------
function level2() {
  const parts = [['1a', '1.1'], ['1b', '1.2'], ['1c', '1.3'], ['1d', '1.4'], ['1e', '1.5'], ['1f', '1.6'], ['2', '2'], ['3a', '3.1'], ['3b', '3.2'], ['3c', '3.3'], ['4', '4'], ['5a', '5.1'], ['5b', '5.2'], ['6', '6'], ['7', '7'], ['8', '8'], ['9', '9'], ['10', '10'], ['11', '11']];
  const M = 'матн «Катр ан-нада»';
  const notes = [], units = [];
  let howto = null;
  for (const [p, b] of parts) {
    const d = req(2, `qatr${p}.js`);
    howto = howto || d.howto;
    const bab = (d.subtitle || `Баб ${b}`).replace(/\s*—.*$/, '');
    (d.review || []).forEach((t) => notes.push(`[Баб ${b}] ${t}`));
    units.push({ label: bab, reviewLabel: bab, lessons: d.lessons.map((l) => convLesson(l, `b${p}.${l.n}`, bab, M, 'шарх Ибн Хишама и аль-Фаузан (углублённо)', 2)) });
  }
  return assemble(2, {
    title: 'Уровень 2. «Катр ан-нада»', book: '«Катр ан-нада ва балль ас-сада» Ибн Хишама (ум. 761 х.)',
    sources: ['Матн: Ибн Хишам, «Катр ан-нада» («Шамиля», № 11376)', 'Шарх Ибн Хишама («Шамиля» / «Турас», № 6970); изложение — с опорой на «Таъджиль ан-нада» аль-Фаузана (№ 2135)', 'Аяты: Шамиля, чтение Хафса'],
    howto, notes, finalTitle: 'Итоговый экзамен уровня 2', finalGoal: '40 вопросов по всему уровню 2.',
  }, units, 2, 2100);
}

// ---------- Уровень 3: «Альфия» (части добавляются по мере готовности: alfN.js) ----------
function level3() {
  const M = 'матн «Альфии»';
  const notes = [], units = [];
  let howto = null;
  for (let p = 1; p <= 300; p++) {
    const f = path.join(SRC, 'level3', `alf${p}.js`);
    if (!fs.existsSync(f)) continue;
    const d = require(f);
    howto = howto || d.howto;
    const title = d.subtitle.replace(/\s*—\s*вычитка\s*$/, '').replace(/\s*\(байты.*$/, '');
    (d.review || []).forEach((t) => notes.push(`[Часть ${p}] ${t}`));
    units.push({ label: `Часть ${p}`, reviewLabel: '', lessons: d.lessons.map((l) => convLesson(l, `${l.n}`, `Часть ${p}`, M, 'шарх Ибн Акиля и примечания Мухйиддина Абд аль-Хамида', 3)) });
  }
  return assemble(3, {
    title: 'Уровень 3. «Альфия» Ибн Малика', book: '«Альфия» Ибн Малика (ум. 672 х.) — по шарху Ибн Усаймина; том 3 в работе (готовые части — в tools/src/level3)',
    sources: ['Матн: Ибн Малик, «Альфия» (байты по печатному шарху Ибн Усаймина)', '«Урок» — шарх Мухаммада ибн Салиха аль-Усаймина (печатное издание, 3 тома)', '«Углублённо» — шарх Ибн Акиля с примечаниями Мухйиддина Абд аль-Хамида («Шамиля» / «Турас», № 9904)', 'Аяты: чтение Хафса; хадисы сверены по «Шамиле»'],
    howto, notes, finalTitle: 'Экзамен по пройденным урокам уровня 3', finalGoal: '40 вопросов по всем пройденным урокам уровня 3.',
  }, units, 3, 3100);
}

fs.mkdirSync(OUT, { recursive: true });
for (const [n, f] of [[1, level1], [2, level2], [3, level3]]) {
  const d = f();
  fs.writeFileSync(path.join(OUT, `level${n}.json`), JSON.stringify(d, null, 1));
  const L = d.lessons, rv = L.filter((l) => l.review && !l.final).length;
  const q = L.filter((l) => !l.review).reduce((a, l) => a + l.questions.length, 0);
  const dq = L.reduce((a, l) => a + l.deep_questions.length, 0);
  console.log(`level${n}: ${L.length - rv - 1} уроков + ${rv} контрольных + экзамен; вопросов ${q} (+${dq} углублённых)`);
}
