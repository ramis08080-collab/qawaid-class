# -*- coding: utf-8 -*-
"""Уровень 3: слабые глаголы I породы — мисаль, аджваф, накыс, лафиф; ибдаль в VIII породе."""
from morph import F, D, K, S, SH, TD, PRON, KEYS, SECOND, MADI_END, PREF, MUD_END, MUD_KIND, MOODS
from morph2 import Form
TK = 'ٍ'   # танвин кясра

class Mithal:
    """مثال с و: وَعَدَ يَعِدُ. drop — выпадает ли و в мудари' (между ي и кясрой, и у части глаголов с фатхой)."""
    kind = 'мисаль'
    def __init__(self, root, mv, uv, masdar, ru='', trans=True, drop=True):
        self.r, self.mv, self.uv, self.masdar, self.ru, self.trans, self.drop = root, mv, uv, masdar, ru, trans, drop
    def madi(self, p='huwa'): r1, r2, r3 = self.r; return r1+F+r2+self.mv+r3+MADI_END[p]
    def _st(self): r1, r2, r3 = self.r; return (r2+self.uv+r3) if self.drop else (r1+S+r2+self.uv+r3)
    def mudari(self, p='huwa', mood='raf'): return PREF[p]+F+self._st()+MUD_END[MUD_KIND[p]][MOODS.index(mood)]
    def amr(self, p='anta'):
        if not self.drop: return None
        return self._st()+MUD_END[MUD_KIND[p]][2]
    def nahy(self, p='anta'): return 'لَا '+self.mudari(p, 'jazm')
    def fail(self): r1, r2, r3 = self.r; return r1+F+'ا'+r2+K+r3+TD
    def mafool(self): r1, r2, r3 = self.r; return ('مَ'+r1+S+r2+D+'و'+r3+TD) if self.trans else None
    def madi_mj(self): r1, r2, r3 = self.r; return r1+D+r2+K+r3+F
    def mudari_mj(self): r1, r2, r3 = self.r; return 'يُ'+'و'+r2+F+r3+D

class Ajwaf:
    """أجوف: قَالَ يَقُولُ (w, баб 1), بَاعَ يَبِيعُ (y, баб 2), خَافَ يَخَافُ (w, баб 4)."""
    kind = 'аджваф'
    def __init__(self, root, bab, masdar, ru='', trans=True):
        self.r, self.bab, self.masdar, self.ru, self.trans = root, bab, masdar, ru, trans
        self.w = root[1]   # و или ي
        self.uv = {1: D, 2: K, 4: F}[bab]; self.long = {1: 'و', 2: 'ي', 4: 'ا'}[bab]
        self.short_madi = {1: D, 2: K, 4: K}[bab]
    def madi(self, p='huwa'):
        r1, _, r3 = self.r; e = MADI_END[p]
        return r1+self.short_madi+r3+e if e.startswith(S) else r1+F+'ا'+r3+e
    def _stem(self, short): r1, _, r3 = self.r; return r1+self.uv+('' if short else self.long)+r3
    def mudari(self, p='huwa', mood='raf'):
        k = MUD_KIND[p]; short = k == 'fpl' or (k == 'sg' and mood == 'jazm')
        return PREF[p]+F+self._stem(short)+MUD_END[k][MOODS.index(mood)]
    def amr(self, p='anta'):
        k = MUD_KIND[p]; return self._stem(k in ('sg', 'fpl'))+MUD_END[k][2]
    def nahy(self, p='anta'): return 'لَا '+self.mudari(p, 'jazm')
    def fail(self): r1, _, r3 = self.r; return r1+F+'ائِ'+r3+TD
    def mafool(self):
        if not self.trans: return None
        r1, _, r3 = self.r; return 'مَ'+r1+(D+'و' if self.w == 'و' else K+'ي')+r3+TD
    def madi_mj(self): r1, _, r3 = self.r; return r1+K+'ي'+r3+F
    def mudari_mj(self): r1, _, r3 = self.r; return 'يُ'+r1+F+'ا'+r3+D

# окончания мудари' накыса: (раф', насб, джазм) после основы ...r2
NQ_END = {
 D: {'sg': (D+'و', D+'وَ', D), 'dual': (D+'وَانِ', D+'وَا', D+'وَا'), 'pl': (D+'ونَ', D+'وا', D+'وا'), 'fsg2': (K+'ينَ', K+'ي', K+'ي'), 'fpl': (D+'ونَ', D+'ونَ', D+'ونَ')},
 K: {'sg': (K+'ي', K+'يَ', K), 'dual': (K+'يَانِ', K+'يَا', K+'يَا'), 'pl': (D+'ونَ', D+'وا', D+'وا'), 'fsg2': (K+'ينَ', K+'ي', K+'ي'), 'fpl': (K+'ينَ', K+'ينَ', K+'ينَ')},
 F: {'sg': (F+'ى', F+'ى', F), 'dual': (F+'يَانِ', F+'يَا', F+'يَا'), 'pl': (F+'وْنَ', F+'وْا', F+'وْا'), 'fsg2': (F+'يْنَ', F+'يْ', F+'يْ'), 'fpl': (F+'يْنَ', F+'يْنَ', F+'يْنَ')},
}
class Naqis:
    """ناقص: دَعَا يَدْعُو, رَمَى يَرْمِي, رَضِيَ يَرْضَى, سَعَى يَسْعَى. lafif='mafruq' — ещё и первая و выпадает (وَقَى يَقِي)."""
    def __init__(self, root, mv, uv, masdar, ru='', trans=True, lafif=None):
        self.r, self.mv, self.uv, self.masdar, self.ru, self.trans, self.lafif = root, mv, uv, masdar, ru, trans, lafif
        self.kind = {'mafruq': 'лафиф мафрук', 'maqrun': 'лафиф макрун'}.get(lafif, 'накыс')
    def madi(self, p='huwa'):
        r1, r2, W = self.r; e = MADI_END[p]; b = r1+F+r2
        if self.mv == F:
            if p == 'huwa': return b+F+('ا' if W == 'و' else 'ى')
            if p == 'huma_m': return b+F+W+F+'ا'
            if p == 'hum': return b+F+'وْا'
            if p in ('hiya', 'huma_f'): return b+F+e[1:]
            return b+F+W+e
        # mv == K, W == ي
        if p == 'hum': return r1+F+r2+D+'وا'
        if e.startswith(S): return b+K+'ي'+e[1:]
        return b+K+'ي'+e
    def _base(self, pre, v):
        r1, r2, _ = self.r
        return pre+v+r2 if self.lafif == 'mafruq' else pre+v+r1+S+r2
    def mudari(self, p='huwa', mood='raf'):
        return self._base(PREF[p], F)+NQ_END[self.uv][MUD_KIND[p]][MOODS.index(mood)]
    def amr(self, p='anta'):
        r1, r2, _ = self.r; end = NQ_END[self.uv][MUD_KIND[p]][2]
        if self.lafif == 'mafruq': return r2+end
        return 'ا'+(D if self.uv == D else K)+r1+S+r2+end
    def nahy(self, p='anta'): return 'لَا '+self.mudari(p, 'jazm')
    def fail(self): r1, r2, _ = self.r; return r1+F+'ا'+r2+TK
    def mafool(self):
        if not self.trans: return None
        r1, r2, W = self.r; return 'مَ'+r1+S+r2+(D+'وّ' if W == 'و' and self.mv == F and self.uv == D else K+'يّ')+TD
    def madi_mj(self): r1, r2, _ = self.r; return r1+D+r2+K+'يَ'
    def mudari_mj(self):
        r1, r2, _ = self.r
        return ('يُو'+r2+F+'ى') if self.lafif == 'mafruq' else ('يُ'+r1+S+r2+F+'ى')

def ib8(root, ru='', trans=True):
    """VIII порода с ибдалем/идгамом: ص ض → طَ, ط → طَّ, ز → دَ, د ذ → دَّ, و → تَّ."""
    r1, r2, r3 = root
    if r1 in 'صض':   A, M, J = r1+S+'طَ'+r2, 'اِ'+r1+S+'طِ'+r2, 'اُ'+r1+S+'طُ'+r2
    elif r1 in 'طظ': A, M, J = r1+SH+F+r2, 'اِ'+r1+SH+K+r2, 'اُ'+r1+SH+D+r2
    elif r1 == 'ز':  A, M, J = 'زْدَ'+r2, 'اِزْدِ'+r2, 'اُزْدُ'+r2
    elif r1 in 'دذ': A, M, J = 'دَّ'+r2, 'اِدِّ'+r2, 'اُدُّ'+r2
    elif r1 == 'و':  A, M, J = 'تَّ'+r2, 'اِتِّ'+r2, 'اُتُّ'+r2
    else: raise ValueError(root)
    return Form(8, root, 'اِ'+A+F+r3, A, K, r3, F, M+F+'ا'+r3+TD, 'اِ', J+K+r3, ru, trans)
