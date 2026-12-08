"""Контрольные наху 1–2: памятка перед проверкой и вопросы по терминам — как в сарфе.

Памятка собирается из уже написанного: название урока и смысл матна (или начало объяснения, если матна в уроке нет).
Вопросы по терминам: «Как это называется по-арабски?» — описание из терминов урока, варианты — термины того же блока.
Скрипт можно запускать повторно. Итоговые экзамены не меняются.
"""
import json, os, re, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nahw_drills as nd
R = nd.R

def cut(s, n=340):
    s = s.strip()
    if len(s) <= n: return s
    m = [x.end() for x in re.finditer(r'[.!?…»)](?=\s)', s[:n])]
    return s[:m[-1]].strip() if m and m[-1] > 80 else s[:n].rsplit(' ', 1)[0] + '…'

def gist(l):
    for s in l.get('sharh') or []:
        b = (s.get('body') or [''])[0]
        if b.startswith('Смысл:') and not b[6:].strip().startswith('…'): return cut(b[6:])
    th = l.get('theory') or []
    return cut(th[0]) if th else (l.get('goal') or '')

def desc(lvl, l, t):
    ru = t['ru'].strip().rstrip('.')
    d = nd.OV.get((f"{lvl}.{l['n']}", t['ar']))
    if not d: d = ru.split(':', 1)[1].strip() if ':' in ru and len(ru.split(':', 1)[1].strip()) >= 12 else ru
    if len(d) < 12 or len(d) > 110 or len(d.split()) < 2: return None
    return d[0].upper() + d[1:]

def main():
    for n in (1, 2):
        p = os.path.join(R, f'nahw/content/level{n}.json'); d = json.load(open(p, encoding='utf-8')); L = d['lessons']; prev = 0; tot = 0
        for l in L:
            if l['final']: continue
            if not l['review']: continue
            cov = [x for x in L if prev < x['n'] < l['n'] and not x['review']]; prev = l['n']
            head = l['theory'][0]
            l['theory'] = [head, f"Перед контрольной повторите уроки {cov[0]['n']}–{cov[-1]['n']}. Ниже главное из каждого урока."] + \
                          [f"Урок {x['n']}. {x['title'].rstrip('.')}. {gist(x)}" for x in cov]
            l['questions'] = [q for q in l['questions'] if q.get('kind') != 'term']
            rid = l['questions'][0]['id'].rsplit('.', 1)[0]; rnd = random.Random(f'{n}.{l["n"]}')
            pool = []; seen = set()
            for x in cov:
                for t in x.get('terms') or []:
                    if t['ar'] not in seen: seen.add(t['ar']); pool.append((x, t))
            ars = [t['ar'] for _, t in pool]; per = {}; qs = []
            for x, t in pool:   # не больше двух терминов с урока, всего до десяти
                dsc = desc(n, x, t)
                if not dsc or per.get(x['n'], 0) >= 2 or re.sub(r'[ً-ْ]', '', t['ar']) in re.sub(r'[ً-ْ]', '', dsc): continue
                per[x['n']] = per.get(x['n'], 0) + 1; qs.append((x, t, dsc))
            if len(qs) > 10: qs = [qs[i] for i in sorted(rnd.sample(range(len(qs)), 10))]
            for k, (x, t, dsc) in enumerate(qs, 1):
                opts = [t['ar']] + rnd.sample([a for a in ars if a != t['ar']], 3); rnd.shuffle(opts)
                l['questions'].append({'kind': 'term', 'prompt': f'Как это называется по-арабски? {dsc}.', 'ar': '', 'options': opts, 'answer': opts.index(t['ar']),
                                       'explain': f"«{t['ar']}» — {t['ru'].strip().rstrip('.')}. Урок {x['n']}.", 'src': 'термины уроков', 'id': f'{rid}.t{k}'})
            tot += len(qs)
        with open(p, 'w', encoding='utf-8') as f: f.write(json.dumps(d, ensure_ascii=False, indent=1))
        print(f'наху {n}: памятки в контрольных, вопросов по терминам: {tot}')

if __name__ == '__main__': main()
