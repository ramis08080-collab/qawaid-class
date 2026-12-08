"""Общие функции для развёрнутых уроков сарфа (richN.py): подстановка текстов,
памятка перед контрольной и вопросы на термины в проверочных уроках."""
import random, re


def apply_rich(lessons, rich):
    """Подставляет развёрнутый текст в уроки. Вопросы, таблицы, аяты и шарх не трогает."""
    for L in lessons:
        r = rich.get(L['n'])
        if not r:
            continue
        L['theory'] = list(r['theory'])
        L['terms'] = [{'ar': a, 'ru': b} for a, b in r['terms']]
        L['examples'] = [{'label': a, 'ar': b} for a, b in r['examples']]
        L['written'] = {'ar': list(r['written'][0]), 'ru': r['written'][1]}


def _covered(lessons):
    """Для каждого проверочного урока — обычные уроки, которые он проверяет."""
    since, done = [], []
    for L in lessons:
        if not L['review']:
            since.append(L); done.append(L); continue
        yield L, (list(done) if L.get('final') or not since else list(since))
        since = []


def add_memo(lessons):
    """Памятка перед контрольной: итог каждого проверяемого урока (последний абзац «Итог урока»)."""
    for R, cov in _covered(lessons):
        lines = []
        for L in cov:
            fin = next((t for t in reversed(L['theory']) if t.startswith('Итог урока.')), None)
            if fin:
                lines.append(f"Урок {L['n']}. {L['title']}. " + fin[len('Итог урока.'):].strip())
        if not lines:
            continue
        head = ('Перед экзаменом повторите весь уровень. Ниже главное из каждого урока.' if R.get('final')
                else f"Перед контрольной повторите уроки {cov[0]['n']}–{cov[-1]['n']}. Ниже главное из каждого урока.")
        tail = 'Если какой-то пункт непонятен, вернитесь к уроку и перечитайте объяснение. В тест входят вопросы на формы, на шарх и на термины.'
        R['theory'] = [head] + lines + [tail]


def add_term_questions(lessons, level, per_review=8, per_final=12):
    """Вопросы «как называется по-арабски…» в проверочные уроки. Старые вопросы и их id не меняются."""
    allterms = [(t['ar'], t['ru']) for L in lessons for t in (L.get('terms') or [])]
    for R, cov in _covered(lessons):
        if any(q['kind'] == 'term' for q in R['questions']):
            continue
        rs = random.Random(700 + level * 100 + R['n'])
        pool = []
        for L in cov:
            for t in (L.get('terms') or []):
                name, _, defin = t['ru'].partition(':')
                defin = defin.strip().rstrip('.')
                # не берём определения, в которых стоит сам арабский термин или его часть
                if not defin or any(w in defin for w in re.findall(r'[ء-يً-ْ]{3,}', t['ar'])):
                    continue
                pool.append((L['n'], t['ar'], name.strip(), defin))
        rs.shuffle(pool)
        k = max(int(q['id'].split('.')[-1]) for q in R['questions'])
        for ln, ar, name, defin in sorted(pool[:per_final if R.get('final') else per_review]):
            near = [t['ar'] for L in cov for t in (L.get('terms') or []) if t['ar'] != ar]   # сначала термины из проверяемых уроков
            wrong = near if len(near) >= 3 else [a for a, _ in allterms if a != ar]
            rs.shuffle(wrong)
            opts = [ar] + wrong[:3]
            rs.shuffle(opts)
            k += 1
            R['questions'].append({'kind': 'term', 'prompt': 'Как это называется по-арабски? ' + defin[0].upper() + defin[1:] + '.',
                                   'ar': '', 'options': opts, 'answer': opts.index(ar),
                                   'explain': f'«{ar}» — {name}: {defin}. Урок {ln}.', 'id': f"{level}.{R['n']}.{k}"})



def _norm_ar(s):
    return re.sub(r'[ً-ْـ"«»،,.:\s]', '', s).replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا')


def apply_matn(lessons, items):
    """Строки матна в блоках шарха и в списках «Из матна»: полная огласовка, смысл, трудные слова.
    items — список словарей src (как строка стоит в уроке), ar, ru, words."""
    by = {_norm_ar(v['src']): v for v in items}
    def conv(m):
        if isinstance(m, dict):
            return m
        v = by.get(_norm_ar(m))
        assert v, 'нет перевода для строки матна: ' + m
        return {'ar': v['ar'], 'ru': v['ru'], 'words': [list(w) for w in v['words']], 'src': m}
    for L in lessons:
        for s in L.get('sharh') or []:
            s['matn'] = [conv(m) for m in (s.get('matn') or []) if m]
        vs = L.get('verses')
        for v in ([vs] if isinstance(vs, dict) else (vs or [])):
            v['lines'] = [conv(m) for m in v['lines']]


# ===== Места, связанные с акыдой: сверены с книгами шейха Ибн Усаймина (Шамиля) =====
_MAIYA = (" По объяснению шейха Ибн Усаймина, это особая ма'ийя, относящаяся к определённым лицам; она означает помощь и поддержку."
          " Аллах при этом возвышен над Своим Троном, над всем сущим («شرح العقيدة الواسطية» в «مجموع فتاوى ورسائل العثيمين», Шамиля №12293, 8/341).")
AQIDA = {
 1: [('ayah_note', 12, 'لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا', _MAIYA)],
 2: [('sharh_set', 9, 'كَسَبَ и اكْتَسَبَ', [
        'Ар-Радый: كَسَبَ — «приобрёл», а اكْتَسَبَ — «приложил старание, чтобы приобрести».',
        'Так он объясняет аят «لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ» (аль-Бакара, 2:286): человеку засчитывается благое, даже если он не старался ради него, а спрашивается с него за то зло, к которому он стремился.',
        'Ар-Радый указывает, что это различие проводит Сибавейх, а другие между этими глаголами не различали.',
        'В тафсире шейха Ибн Усаймина: «لَهَا مَا كَسَبَتْ» — душе принадлежит то благое, что она совершила, и из него ничего не убавится; «وَعَلَيْهَا مَا اكْتَسَبَتْ» — на ней тот грех, что она совершила, и никто не понесёт его за неё. Шейх говорит, что «الكَسْبُ» и «الاِكْتِسَابُ» значат одно и то же, и приводит другое мнение: «касб» — о благом, пути которого шире, а «иктисаб» — о дурном, пути которого уже («تفسير العثيمين: الفاتحة والبقرة», Шамиля №544, 3/451–452).',
        'Учителю: при объяснении аята опирайтесь на тафсир; слова ар-Радыя — замечание грамматиста о разнице двух глаголов.'])],
 3: [('ayah_meaning', 1, 'وَوَجَدَكَ ضَالًّا فَهَدَى', 'Он нашёл тебя не знающим и повёл прямым путём'),
     ('ayah_note', 1, 'وَوَجَدَكَ ضَالًّا فَهَدَى', " «ضَالًّا» здесь, по тафсиру шейха Ибн Усаймина, — «не знающим»: до ниспослания откровения Пророк ﷺ не знал Писания («تفسير العثيمين: جزء عم», Шамиля №151168, с. 236)."),
     ('theory_replace', 1, '«Он нашёл тебя заблудшим и повёл прямым путём»', '«Он нашёл тебя не знающим и повёл прямым путём»'),
     ('ayah_note', 6, 'قَالَ لَا تَخَافَا إِنَّنِي مَعَكُمَا أَسْمَعُ وَأَرَى', _MAIYA)],
 4: [('sharh_replace', 24, 'слова уже в форме тасгыра (كُمَيْتٌ, мухаймин)',
      'слова в форме тасгыра (كُمَيْتٌ) и слова, которые только похожи на неё по виду, но уменьшительными не являются (مُهَيْمِنٌ، مُسَيْطِرٌ)')],
}


def apply_aqida(lessons, level):
    for op in AQIDA.get(level, []):
        kind, n = op[0], op[1]
        L = next(x for x in lessons if x['n'] == n)
        if kind in ('ayah_note', 'ayah_meaning'):
            a = next(a for a in L['ayat'] if a['text'] == op[2])
            if kind == 'ayah_meaning':
                a['meaning'] = op[3]
            elif op[3].strip() not in (a.get('note') or ''):
                a['note'] = (a.get('note') or '').rstrip('.') + '.' + op[3]
        elif kind == 'sharh_set':
            next(s for s in L['sharh'] if s['title'] == op[2])['body'] = list(op[3])
        elif kind == 'sharh_replace':
            hit = 0
            for s in L['sharh']:
                for i, t in enumerate(s['body']):
                    if op[2] in t:
                        s['body'][i] = t.replace(op[2], op[3]); hit += 1
            assert hit or any(op[3] in t for s in L['sharh'] for t in s['body']), op
        elif kind == 'theory_replace':
            L['theory'] = [t.replace(op[2], op[3]) for t in L['theory']]
