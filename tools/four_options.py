"""Доводит вопросы до четырёх вариантов ответа: наху 1–3 и сарф 1, 4.

Верный ответ и его номер не меняются: новые (неверные) варианты дописываются в конец, приложение само
перемешивает порядок. Запуск повторный безопасен. Правила — для частых наборов ответов; MANUAL — для остальных
(по id вопроса). Запускается из tools/build_index.py перед сборкой указателя.
"""
import json, os, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def cap(model, s):
    """Регистр первой буквы — как у образца."""
    return s[:1].upper() + s[1:] if model[:1].isupper() else s[:1].lower() + s[1:]

CASE = {'рафъ': 'рафъ', 'рафъе': 'рафъ', 'рафъа': 'рафъ', "раф'": 'рафъ', 'насб': 'насб', 'насбе': 'насб', 'насба': 'насб',
        'хафд': 'джарр', 'хафде': 'джарр', 'джарр': 'джарр', 'джарра': 'джарр', 'джазм': 'джазм', 'джазме': 'джазм', 'джазма': 'джазм'}
def case_rule(opts, lvl):
    heads = []
    for o in opts:
        w = re.split(r'[\s:,(]', o.strip().lower().replace('в ', '', 1) if o.lower().startswith('в ') else o.strip().lower())[0]
        if w not in CASE: return None
        heads.append((w, o))
    have = {CASE[w] for w, _ in heads}
    if len(have) != 3: return None
    miss = ({'рафъ', 'насб', 'джарр', 'джазм'} - have).pop()
    short = min(opts, key=len); w0 = [w for w, o in heads if o == short][0]; pre = 'в ' if short.lower().startswith('в ') else ''
    hafd = any(w.startswith('хафд') for w, _ in heads) or (lvl == 1 and miss == 'джарр')
    base = {'рафъ': 'рафъ', 'насб': 'насб', 'джарр': 'хафд' if hafd else 'джарр', 'джазм': 'джазм'}[miss]
    end = 'е' if w0.endswith('е') else 'а' if w0.endswith('а') and w0 not in ('джарра',) or w0 == 'джарра' else ''
    if short.lower().startswith('в ') and not end: pass
    return [cap(short, pre + base + end)]

def rules(q, lvl):
    o = q['options']; key = ' | '.join(sorted(x.lower() for x in o))
    r = case_rule(o, lvl)
    if r: return r
    T = {
     'исм | фиъль | харф': ['джумля (предложение)'], 'глагол | имя | частица': ['Предложение'],
     'исм | фиъль мады | фиъль мудариъ': ['харф'], 'фиъль амр | фиъль мады | фиъль мудариъ': ['исм'],
     'исм | фиъль амр | фиъль мудариъ': ['харф'], 'фиъль мады | фиъль мудариъ | харф': ['исм'],
     'амр | мады | мудариъ': ['масдар'], "амр | мади | мудари'": ['масдар'],
     'дамма | кясра | фатха': ['Сукун'], 'двойственное | единственное | множественное': ['не имеет числа'],
     'невозможность | соответствие | тяжесть': ['Остановка (вакф)'],
     "васль | кат'": ['мадда (آ)', 'хамзы нет'], "насб и джарр | раф'": ['джазм', 'мабни (не меняется)'],
     "кыяси | сама'и": ['шазз (отклонение)', 'не образуется'], 'непереходный | переходный': ['джамид (не спрягается)', 'неполный, как «كَانَ»'],
     'джамид | неполностью спрягаемый | полностью спрягаемый': ['не глагол, а имя глагола'],
     'большого числа | малого числа | сыгат мунтаха-ль-джумуъ': ['целое (правильное) множественное'],
     'فُعَيْعِلٌ | فُعَيْعِيلٌ | فُعَيْلٌ': ['فُعَالٌ'],
    }
    if key in T: return [cap(o[0], x) if not re.search('[؀-ۿ]', x[:1]) else x for x in T[key]]
    # три огласовки мудари' одного глагола → четвёртый вариант с даммой у приставки
    if len(o) == 3 and all(re.match('^يَ', x) and not re.search('[А-Яа-я]', x) for x in o):
        base = max(o, key=lambda x: x.count('ُ')); return ['يُ' + base[2:]]
    return None

MANUAL = {}
def load_manual():
    p = os.path.join(R, 'tools/four_options_manual.txt')
    if not os.path.exists(p): return
    for ln in open(p, encoding='utf-8'):
        ln = ln.rstrip('\n')
        if not ln.strip() or ln.startswith('#'): continue
        qid, rest = ln.split('\t', 1); MANUAL[qid] = [x.strip() for x in rest.split('\t') if x.strip()]

def apply(path, lvl, report=None):
    raw = open(path, encoding='utf-8').read(); d = json.loads(raw); ch = 0; left = []
    pretty = raw.startswith('{\n')
    for l in d['lessons']:
        for q in l['questions'] + (l.get('deep_questions') or []):
            if len(q['options']) >= 4: continue
            add = MANUAL.get(str(q['id'])) or rules(q, lvl)
            if not add: left.append((l['n'], q)); continue
            add = [a for a in add if a not in q['options']][:4 - len(q['options'])]
            q['options'] = q['options'] + add; ch += 1
            if len(q['options']) < 4: left.append((l['n'], q))
            assert len(set(q['options'])) == len(q['options']), q['id']
    if ch:
        out = json.dumps(d, ensure_ascii=False, indent=1) + ('\n' if raw.endswith('\n') else '') if pretty else json.dumps(d, ensure_ascii=False, separators=(',', ':'))
        open(path, 'w', encoding='utf-8').write(out)
    if report is not None: report.extend((path, n, q) for n, q in left)
    return ch, len(left)

FILES = [('content/level1.json', 0), ('content/level4.json', 0), ('nahw/content/level1.json', 1), ('nahw/content/level2.json', 2), ('nahw/content/level3.json', 3)]
def main(dump=None):
    load_manual(); rep = []
    for f, lvl in FILES:
        ch, left = apply(os.path.join(R, f), lvl, rep); print(f, 'дополнено:', ch, '| осталось:', left)
    if dump:
        with open(dump, 'w', encoding='utf-8') as fh:
            for path, n, q in rep: fh.write(f"{q['id']}\t{os.path.basename(os.path.dirname(os.path.dirname(path)))[:4]}{path[-6]}·{n}\t{q['prompt']}\t{' | '.join(('*' if i == q['answer'] else '') + x for i, x in enumerate(q['options']))}\n")
    return rep

if __name__ == '__main__':
    import sys; main(sys.argv[1] if len(sys.argv) > 1 else None)
