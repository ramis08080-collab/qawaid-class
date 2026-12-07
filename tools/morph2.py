# -*- coding: utf-8 -*-
"""Уровень 2: производные породы (II–X, руба'и), маджхуль, удвоенный и хамзованный глагол."""
from morph import F, D, K, S, SH, TD, PRON, KEYS, SECOND, MADI_END, PREF, MUD_END, MUD_KIND, MOODS

def orth(s):
    """правописание хамзы в конце и начале слова (для махмуза)"""
    for a, b in (('أَأْ', 'آ'), ('أُأْ', 'أُو'), ('أَا', 'آ'), ('أُو', 'ؤُو'), ('أِي', 'ئِي'), ('أْنَ', 'أْنَ')):
        s = s.replace(a, b)
    return s

class Form:
    """Глагол производной породы. Задаётся частями:
    mb — основа мади до последней корневой включительно (без конечной огласовки),
    A, v, last — основа мудари' без приставки: A + v + last,
    pv — огласовка приставки мудари' (D для II, III, IV и руба'и),
    mj — основа маджхуля мади, hz — хамза амра ('' если не нужна), masdar."""
    def __init__(self, num, root, mb, A, v, last, pv, masdar, hz='', mj=None, ru='', trans=True):
        self.num, self.root, self.mb, self.A, self.v, self.last, self.pv = num, root, mb, A, v, last, pv
        self.masdar, self.hz, self.mj, self.ru, self.trans = masdar, hz, mj, ru, trans
    def madi(self, p='huwa'): return orth(self.mb + MADI_END[p])
    def mudari(self, p='huwa', mood='raf'):
        return orth(PREF[p] + self.pv + self.A + self.v + self.last + MUD_END[MUD_KIND[p]][MOODS.index(mood)])
    def amr(self, p='anta'): return orth(self.hz + self.A + self.v + self.last + MUD_END[MUD_KIND[p]][2])
    def nahy(self, p='anta'): return 'لَا ' + self.mudari(p, 'jazm')
    def fail(self): return 'مُ' + self.A + K + self.last + TD
    def mafool(self): return ('مُ' + self.A + F + self.last + TD) if self.trans else None
    def madi_mj(self, p='huwa'): return orth(self.mj + MADI_END[p]) if self.mj else None
    def mudari_mj(self, p='huwa'):
        return orth(PREF[p] + D + self.A + F + self.last + MUD_END[MUD_KIND[p]][0]) if self.mj else None

def mk(num, root, ru='', trans=True, masdar=None):
    r1, r2, r3 = root
    P = {
     2: (r1+F+r2+SH+F+r3, r1+F+r2+SH, K, D, 'تَ'+r1+S+r2+K+'ي'+r3+TD, '', r1+D+r2+SH+K+r3),
     3: (r1+F+'ا'+r2+F+r3, r1+F+'ا'+r2, K, D, 'مُ'+r1+F+'ا'+r2+F+r3+F+'ةٌ', '', r1+D+'و'+r2+K+r3),
     4: ('أَ'+r1+S+r2+F+r3, r1+S+r2, K, D, 'إِ'+r1+S+r2+F+'ا'+r3+TD, 'أَ', 'أُ'+r1+S+r2+K+r3),
     5: ('تَ'+r1+F+r2+SH+F+r3, 'تَ'+r1+F+r2+SH, F, F, 'تَ'+r1+F+r2+SH+D+r3+TD, '', 'تُ'+r1+D+r2+SH+K+r3),
     6: ('تَ'+r1+F+'ا'+r2+F+r3, 'تَ'+r1+F+'ا'+r2, F, F, 'تَ'+r1+F+'ا'+r2+D+r3+TD, '', 'تُ'+r1+D+'و'+r2+K+r3),
     7: ('اِنْ'+r1+F+r2+F+r3, 'نْ'+r1+F+r2, K, F, 'اِنْ'+r1+K+r2+F+'ا'+r3+TD, 'اِ', None),
     8: ('اِ'+r1+S+'تَ'+r2+F+r3, r1+S+'تَ'+r2, K, F, 'اِ'+r1+S+'تِ'+r2+F+'ا'+r3+TD, 'اِ', 'اُ'+r1+S+'تُ'+r2+K+r3),
     10: ('اِسْتَ'+r1+S+r2+F+r3, 'سْتَ'+r1+S+r2, K, F, 'اِسْتِ'+r1+S+r2+F+'ا'+r3+TD, 'اِ', 'اُسْتُ'+r1+S+r2+K+r3),
    }[num]
    mb, A, v, pv, ms, hz, mj = P
    return Form(num, root, mb, A, v, r3, pv, masdar or ms, hz, mj, ru, trans and num != 7)

def ruba(root, ru='', tafa=False):
    r1, r2, r3, r4 = root
    if not tafa:
        return Form('Q1', root, r1+F+r2+S+r3+F+r4, r1+F+r2+S+r3, K, r4, D, r1+F+r2+S+r3+F+r4+F+'ةٌ', '', r1+D+r2+S+r3+K+r4, ru)
    return Form('Q2', root, 'تَ'+r1+F+r2+S+r3+F+r4, 'تَ'+r1+F+r2+S+r3, F, r4, F, 'تَ'+r1+F+r2+S+r3+D+r4+TD, '', None, ru, False)

FORM_NAME = {2:'II · فَعَّلَ', 3:'III · فَاعَلَ', 4:'IV · أَفْعَلَ', 5:'V · تَفَعَّلَ', 6:'VI · تَفَاعَلَ', 7:'VII · اِنْفَعَلَ', 8:'VIII · اِفْتَعَلَ', 10:'X · اِسْتَفْعَلَ', 'Q1':'руба\'и · فَعْلَلَ', 'Q2':'руба\'и · تَفَعْلَلَ'}
FORM_PAT = {n: mk(n, 'فعل') for n in (2,3,4,5,6,7,8,10)}   # образцы на ف ع ل

class Mud:
    """Удвоенный глагол I породы (مَدَّ يَمُدُّ): слияние при гласном окончании, разделение при сукуне."""
    def __init__(self, root, mv, uv, masdar, ru=''):
        self.r, self.mv, self.uv, self.masdar, self.ru = root, mv, uv, masdar, ru
    def madi(self, p='huwa'):
        r1, r2, _ = self.r; e = MADI_END[p]
        return r1+F+r2+self.mv+r2+e if e.startswith(S) else r1+F+r2+SH+e
    def mudari(self, p='huwa', mood='raf', fakk=False):
        r1, r2, _ = self.r; kind = MUD_KIND[p]; e = MUD_END[kind][MOODS.index(mood)]
        if kind == 'fpl' or (fakk and kind == 'sg' and mood == 'jazm'):
            return PREF[p]+F+r1+S+r2+self.uv+r2+e
        if kind == 'sg' and mood == 'jazm': e = F    # لَمْ يَمُدَّ — слияние с фатхой
        return PREF[p]+F+r1+self.uv+r2+SH+e
    def amr(self, p='anta', fakk=False):
        r1, r2, _ = self.r; kind = MUD_KIND[p]
        if kind == 'fpl' or fakk:
            if kind in ('sg', 'fpl'):
                return 'ا'+(D if self.uv == D else K)+r1+S+r2+self.uv+r2+MUD_END[kind][2]
        e = MUD_END[kind][2]
        if kind == 'sg': e = F
        return r1+self.uv+r2+SH+e
