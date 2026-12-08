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
