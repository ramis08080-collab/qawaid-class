"""Собирает общий указатель уроков content/index.json и облегчённые файлы нахва content/nahwN.json.

Нахв приходит из nahw/content/levelN.json (ветка курса синтаксиса). Для учеников из него убираются поля
только для учителя (review_notes, howto, meta.pages, src, key) и углублённые вопросы (deep_questions):
по решению учителя они в тесты и экзамены по умолчанию не входят.
Коды уровней: сарф — 1–4, нахв — 11–13 (10 + номер уровня), баляга — 21–23 (20 + номер уровня). Эти же коды хранятся в базе в поле level.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import four_options
four_options.main()  # во всех вопросах должно быть четыре варианта ответа
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = lambda p: json.load(open(os.path.join(R, p), encoding='utf-8'))
def W(p, d):
    with open(os.path.join(R, p), 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
idx = {}
def add(code, d):
    idx[str(code)] = {'pass_pct': d['pass_pct'], 'lessons': [
        {'n': l['n'], 'title': l['title'], 'goal': l.get('goal') or '', 'review': bool(l['review']), 'final': bool(l['final']), 'unit': l.get('unit') or ''} for l in d['lessons']]}
for n in (1, 2, 3, 4): add(n, J(f'content/level{n}.json'))
for n in (1, 2, 3):
    d = J(f'nahw/content/level{n}.json')
    for k in ('review_notes', 'howto'): d.pop(k, None)
    ids = set()
    for i, l in enumerate(d['lessons']):
        assert l['n'] == i + 1, (n, l['n'])
        for k in ('deep_questions', 'meta', 'key'): l.pop(k, None)
        for q in l['questions']:
            q.pop('src', None); q.pop('ar', None) if not q.get('ar') else None
            assert q['id'] not in ids and 0 <= q['answer'] < len(q['options']) and len(q['options']) == 4 and len(set(q['options'])) == 4, q['id']
            ids.add(q['id'])
        assert len(l['questions']) >= l['test_n'], (n, l['n'])
    W(f'content/nahw{n}.json', d); add(10 + n, d)
for n in (1, 2, 3):
    if os.path.exists(os.path.join(R, f'content/balagha{n}.json')): add(20 + n, J(f'content/balagha{n}.json'))
W('content/index.json', idx)
for k, v in idx.items(): print(k, len(v['lessons']))
