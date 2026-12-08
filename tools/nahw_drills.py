"""Тренажёрные задания для наху 1–2 (уровни 11–12), собранные из уже написанного в уроках.

1) «Термин — значение»: термины урока; если их меньше пяти — добавляются термины предыдущих уроков (повторение).
2) «Распределите примеры по группам»: примеры урока под их же подписями (только где подписи — виды, а не «Из Корана»).
   Уроки, где одна и та же фраза подходит к двум группам, перечислены в SKIP_SORT и задания не получают.
Скрипт можно запускать повторно: поле drills каждый раз собирается заново.
"""
import json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GENERIC = re.compile(r'из корана|в коране|из матна|для разбора|разбор|составленн|как это звучит|пример|сравн|хадис|стих|всё вместе|вместе|цепочк|оба |оба$|три |два |две |четыре |пять |шесть |все |\d', re.I)
SKIP_SORT = {1: set(), 2: set()}
try: from nahw_drills_skip import SKIP_SORT
except ImportError: pass

OV = {}
for _l in open(os.path.join(R, 'tools/nahw_drills_short.txt'), encoding='utf-8'):
    if _l.strip() and not _l.startswith('#'):
        _k, _a, _v = _l.rstrip('\n').split('\t'); OV[(_k, _a)] = _v

def short(ru):
    ru = ru.strip().rstrip('.')
    if len(ru) <= 60: return ru
    if ':' in ru:   # длинное определение: берём само объяснение (или его первую часть), а не одну транскрипцию
        tail = ru.split(':', 1)[1].strip()
        if 8 <= len(tail) <= 60: return tail
        t = re.split(r'[;—(]|, ', tail, maxsplit=1)[0].strip()   # обрезанное объяснение берём, только если оно не куцее
        if len(t) <= 60 and len(t.split()) >= 4 and not t.endswith(('«', ' и', ' в', ' на', 'показывает')): return t
    h = re.split(r'[:—(;]|, ', ru, maxsplit=1)[0].strip().rstrip('.')
    return h if 3 <= len(h) <= 60 else None

def term_pairs(L, i, lvl):
    it = []
    def add(t, ln):
        r = OV.get((f'{lvl}.{ln}', t['ar'])) or short(t['ru'])
        if r and t['ar'] not in {x[0] for x in it} and r.lower() not in {x[1].lower() for x in it}: it.append([t['ar'], r])
    for t in L[i].get('terms') or []: add(t, L[i]['n'])
    own = len(it); j = i - 1
    while len(it) < 5 and j >= 0:
        if not L[j]['review'] and not L[j]['final']:
            for t in L[j].get('terms') or []:
                if len(it) < 6: add(t, L[j]['n'])
        j -= 1
    if len(it) < 4: return None
    return {'t': 'pairs', 'title': 'Термин — значение' if own == len(it) else 'Термин — значение (с повторением прошлых уроков)', 'items': it}

def split(ar):
    out = []
    for p in re.split(r'\s+—\s+|؛\s*|(?<=\))\.\s+|(?<=[؀-ۿً-ْ»﴾])\.\s+', ar):
        p = p.strip().rstrip('.').strip()
        if p: out.append(p)
    return out

def sort_drill(l):
    ex = [e for e in l.get('examples') or [] if e.get('label') and not GENERIC.search(e['label']) and '—' not in e['label'] and '/' not in e['label'] and len(e['label']) <= 42]
    if not 2 <= len(ex) <= 4 or len({e['label'] for e in ex}) != len(ex): return None
    cnt = {}; per = []
    for g, e in enumerate(ex):
        ps = [p for p in split(e['ar']) if len(p) <= 64 and re.search(r'[؀-ۿ]', p) and not re.search(r'[Ѐ-ӿ]', p)]
        per.append(ps)
        for p in set(ps): cnt[p] = cnt.get(p, 0) + 1
    items = [[p, g] for g, ps in enumerate(per) for p in dict.fromkeys(ps) if cnt[p] == 1]
    if len(items) < 4 or len({g for _, g in items}) < len(ex): return None
    return {'t': 'sort', 'title': 'К какой группе относится пример?', 'groups': [e['label'] for e in ex], 'items': items}

def main(show=False):
    for n in (1, 2):
        p = os.path.join(R, f'nahw/content/level{n}.json'); d = json.load(open(p, encoding='utf-8')); L = d['lessons']; a = b = 0
        for i, l in enumerate(L):
            l.pop('drills', None)
            if l['review'] or l['final']: continue
            dr = []
            x = term_pairs(L, i, n)
            if x: dr.append(x); a += 1
            if l['n'] not in SKIP_SORT[n]:
                s = sort_drill(l)
                if s:
                    dr.append(s); b += 1
                    if show: print(f"{n}.{l['n']} " + ' || '.join(f"[{g}] " + ' ; '.join(t for t, k in s['items'] if k == gi) for gi, g in enumerate(s['groups'])))
            if dr: l['drills'] = dr
        with open(p, 'w', encoding='utf-8') as f: f.write(json.dumps(d, ensure_ascii=False, indent=1))
        print(f'наху {n}: пары в {a} уроках, группы в {b} уроках', file=sys.stderr)

if __name__ == '__main__': main('-v' in sys.argv)
