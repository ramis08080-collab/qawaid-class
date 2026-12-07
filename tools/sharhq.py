# -*- coding: utf-8 -*-
"""Вопросы по шарху в повторениях и экзаменах: контрольная берёт вопросы пройденных с прошлой контрольной уроков,
общее повторение и итоговый экзамен — вопросы всего уровня."""
import random
def add_review_sharh(lessons, SQ, level):
    rs = random.Random(900 + level); since = []
    for L in lessons:
        if not L['review']: since.append(L['n']); continue
        whole = L['final'] or not since or 'контрольная' not in L['title']
        for n, pr, a, wrong, ex in SQ:
            if whole or n in since:
                o = wrong + [a]; rs.shuffle(o)
                L['questions'].append({'kind': 'sharh', 'prompt': pr, 'ar': '', 'options': o, 'answer': o.index(a),
                                       'explain': ex, 'id': f"{level}.{L['n']}.{len(L['questions'])+1}"})
        if 'контрольная' in L['title']: since = []
