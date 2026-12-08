"""Подставляет развёрнутые тексты уроков (richN.py) в готовый content/levelN.json, не пересобирая вопросы.

Сборщики уровней подбирают неверные варианты ответов заново при каждом запуске, поэтому для правки
одних только текстов уроков пересборка не нужна: вопросы остаются байт в байт прежними.
Запуск: python3 tools/apply_rich.py 1
"""
import importlib, json, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(R, 'tools'))
for n in sys.argv[1:]:
    mod = importlib.import_module('rich' + n)
    p = os.path.join(R, 'content', f'level{n}.json')
    d = json.load(open(p, encoding='utf-8'))
    before = [list(l['questions']) for l in d['lessons']]
    mod.apply_rich(d['lessons'])
    if hasattr(mod, 'apply_drills'): mod.apply_drills(d['lessons'], d.get('verbs') or [])
    # старые вопросы остаются на своих местах; новые (на термины) только дописываются в конец проверочных уроков
    assert all(l['questions'][:len(b)] == b and (l['review'] or len(l['questions']) == len(b)) for l, b in zip(d['lessons'], before))
    import richlib; richlib.apply_aqida(d['lessons'], int(n))
    if hasattr(mod, 'fix_questions'): print('исправлено вопросов:', mod.fix_questions(d['lessons']))
    json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('уровень', n, '— тексты обновлены в', sum(1 for l in d['lessons'] if l.get('terms')), 'уроках')
