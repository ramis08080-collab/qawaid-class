"""Иконки приложения: логотип Darul Maarif на синем фоне (название «Грамматика» — в manifest.webmanifest). Запуск: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = Image.open(os.path.join(HERE, 'logo-darul-maarif.png')).convert('RGB')
CX, CY, R = 627, 618, 476
S = 1024
def make(scale=1.0):
    # фон: тот же синий, чуть светлее сверху
    bg = Image.new('RGB', (S, S)); px = bg.load()
    for y in range(S):
        t = y / S; c = (int(14 - 10 * t), int(34 - 20 * t), int(172 - 26 * t))
        for x in range(S): px[x, y] = c
    d = int(820 * scale); crop = src.crop((CX - R, CY - R, CX + R, CY + R)).resize((d, d), Image.LANCZOS)
    m = Image.new('L', (d * 4, d * 4), 0); ImageDraw.Draw(m).ellipse((6, 6, d * 4 - 6, d * 4 - 6), fill=255); m = m.resize((d, d), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    bg.paste(crop, ((S - d) // 2, (S - d) // 2), m)
    return bg
full = make(1.0); mask = make(0.88)
out = os.path.join(os.path.dirname(HERE), 'icons') + '/'
full.resize((512, 512), Image.LANCZOS).save(out + 'icon-512.png'); full.resize((192, 192), Image.LANCZOS).save(out + 'icon-192.png')
full.resize((180, 180), Image.LANCZOS).save(out + 'apple-touch-icon.png'); full.resize((32, 32), Image.LANCZOS).save(out + 'favicon-32.png')
mask.resize((512, 512), Image.LANCZOS).save(out + 'maskable-512.png')
