"""Шарх шейха Ибн Усаймина («شرح الآجرومية») в уроках наху 1.

Данные — tools/iu_sharh.json: {номер урока: {"pages": "с. …", "body": [абзацы], "questions": [[вопрос, [4 варианта], номер верного, пояснение], …]}}.
Скрипт идемпотентен: удаляет прежний блок «Шарх шейха Ибн Усаймина» и вопросы с src «шарх Ибн Усаймина» и ставит их заново.
Запуск: python3 tools/iu_sharh.py, затем python3 tools/build_index.py.
"""
import json, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TITLE, SRC, BOOK = 'Шарх шейха Ибн Усаймина', 'шарх Ибн Усаймина', 'Ибн Усаймин, «شرح الآجرومية»'

def main():
    data = json.load(open(os.path.join(R, 'tools/iu_sharh.json'), encoding='utf-8'))
    p = os.path.join(R, 'nahw/content/level1.json'); d = json.load(open(p, encoding='utf-8'))
    by = {l['n']: l for l in d['lessons']}
    for n, x in sorted(data.items(), key=lambda kv: int(kv[0])):
        l = by[int(n)]
        l['sharh'] = [s for s in l['sharh'] if s['title'] != TITLE] + [{'title': TITLE, 'src': f"{BOOK}, с. {x['pages']} (пересказ по смыслу)", 'matn': [], 'body': x['body']}]
        l['questions'] = [q for q in l['questions'] if q.get('src') != SRC]
        base, k = l['questions'][-1]['id'].rsplit('.', 1); k = int(k)
        for i, (pr, opts, a, ex) in enumerate(x.get('questions', []), 1):
            assert len(opts) == 4 and len(set(opts)) == 4 and 0 <= a < 4, (n, pr)
            l['questions'].append({'kind': 'own', 'prompt': pr, 'ar': '', 'options': opts, 'answer': a, 'explain': ex, 'src': SRC, 'id': f'{base}.{k + i}'})
    with open(p, 'w', encoding='utf-8') as f: f.write(json.dumps(d, ensure_ascii=False, indent=1))
    print('уроков с шархом Ибн Усаймина:', len(data))

if __name__ == '__main__': main()
