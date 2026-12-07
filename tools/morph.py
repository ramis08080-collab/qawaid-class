# -*- coding: utf-8 -*-
"""Спряжение правильного (салим) трёхбуквенного глагола I породы.
Только для корней без ء، و، ي и без удвоения — уровень 1."""
F, D, K, S, SH = 'َ', 'ُ', 'ِ', 'ْ', 'ّ'
TF, TD = 'ً', 'ٌ'
WEAK = set('اويءأإؤئىة')

# порядок 14 местоимений (традиционный)
PRON = [
 ('huwa', 'هُوَ', 'он'), ('huma_m', 'هُمَا', 'они двое (м.)'), ('hum', 'هُمْ', 'они (м.)'),
 ('hiya', 'هِيَ', 'она'), ('huma_f', 'هُمَا', 'они две (ж.)'), ('hunna', 'هُنَّ', 'они (ж.)'),
 ('anta', 'أَنْتَ', 'ты (м.)'), ('antuma_m', 'أَنْتُمَا', 'вы двое (м.)'), ('antum', 'أَنْتُمْ', 'вы (м.)'),
 ('anti', 'أَنْتِ', 'ты (ж.)'), ('antuma_f', 'أَنْتُمَا', 'вы две (ж.)'), ('antunna', 'أَنْتُنَّ', 'вы (ж.)'),
 ('ana', 'أَنَا', 'я'), ('nahnu', 'نَحْنُ', 'мы'),
]
KEYS = [p[0] for p in PRON]
SECOND = ['anta', 'antuma_m', 'antum', 'anti', 'antuma_f', 'antunna']

MADI_END = {
 'huwa': F, 'huma_m': F + 'ا', 'hum': D + 'وا', 'hiya': F + 'تْ', 'huma_f': F + 'تَا', 'hunna': S + 'نَ',
 'anta': S + 'تَ', 'antuma_m': S + 'تُمَا', 'antum': S + 'تُمْ', 'anti': S + 'تِ', 'antuma_f': S + 'تُمَا',
 'antunna': S + 'تُنَّ', 'ana': S + 'تُ', 'nahnu': S + 'نَا',
}
PREF = {'huwa': 'ي', 'huma_m': 'ي', 'hum': 'ي', 'hiya': 'ت', 'huma_f': 'ت', 'hunna': 'ي',
        'anta': 'ت', 'antuma_m': 'ت', 'antum': 'ت', 'anti': 'ت', 'antuma_f': 'ت', 'antunna': 'ت',
        'ana': 'أ', 'nahnu': 'ن'}
# окончания мудари': (раф', насб, джазм)
MUD_END = {
 'sg': (D, F, S),
 'dual': (F + 'انِ', F + 'ا', F + 'ا'),
 'pl': (D + 'ونَ', D + 'وا', D + 'وا'),
 'fsg2': (K + 'ينَ', K + 'ي', K + 'ي'),
 'fpl': (S + 'نَ', S + 'نَ', S + 'نَ'),
}
MUD_KIND = {'huwa': 'sg', 'huma_m': 'dual', 'hum': 'pl', 'hiya': 'sg', 'huma_f': 'dual', 'hunna': 'fpl',
            'anta': 'sg', 'antuma_m': 'dual', 'antum': 'pl', 'anti': 'fsg2', 'antuma_f': 'dual',
            'antunna': 'fpl', 'ana': 'sg', 'nahnu': 'sg'}
FAIL_OK = {'لعب'}  # لَاعِبٌ употребительно
MOODS = ('raf', 'nasb', 'jazm')
FIVE = {'huma_m', 'hum', 'huma_f', 'antuma_m', 'antum', 'anti', 'antuma_f'}  # «пять глаголов» (7 лиц, 5 форм)

class Verb:
    def __init__(self, root, mv, uv, masdar=None, trans=True, ru=''):
        assert len(root) == 3 and not (set(root) & WEAK) and root[1] != root[2], root
        assert mv in (F, K, D) and uv in (F, K, D)
        self.r, self.mv, self.uv, self.masdar, self.trans, self.ru = root, mv, uv, masdar, trans, ru
    @property
    def bab(self):
        return {(F, D): 1, (F, K): 2, (F, F): 3, (K, F): 4, (K, K): 5, (D, D): 6}[(self.mv, self.uv)]
    def madi(self, p='huwa'):
        r1, r2, r3 = self.r
        return r1 + F + r2 + self.mv + r3 + MADI_END[p]
    def mudari(self, p='huwa', mood='raf'):
        r1, r2, r3 = self.r
        return PREF[p] + F + r1 + S + r2 + self.uv + r3 + MUD_END[MUD_KIND[p]][MOODS.index(mood)]
    def amr(self, p='anta'):
        assert p in SECOND
        r1, r2, r3 = self.r
        hamza = 'ا' + (D if self.uv == D else K)
        return hamza + r1 + S + r2 + self.uv + r3 + MUD_END[MUD_KIND[p]][2]
    def nahy(self, p='anta'):
        return 'لَا ' + self.mudari(p, 'jazm')
    def fail(self):
        # فَاعِلٌ — от فَعَلَ и переходного فَعِلَ (Бакура, бейт 33); у непереходного фа'иля и фа'уля — иные вазны
        if self.bab == 6 or (self.mv == K and not self.trans and self.r not in FAIL_OK):
            return None
        r1, r2, r3 = self.r
        return r1 + F + 'ا' + r2 + K + r3 + TD
    def mafool(self):
        if not self.trans:
            return None
        r1, r2, r3 = self.r
        return 'مَ' + r1 + S + r2 + D + 'و' + r3 + TD
    def chain(self):
        """упрощённый тасриф истилахи уровня 1"""
        s = f"{self.madi()} {self.mudari()} {self.masdar} فَهُوَ {self.fail()}"
        if self.trans:
            s += f" وَذَاكَ {self.mafool()}"
        return s + f"، الأَمْرُ مِنْهُ {self.amr()}، وَالنَّهْيُ عَنْهُ {self.nahy()}"

def strip(s):
    return ''.join(ch for ch in s if not ('ً' <= ch <= 'ْ'))
