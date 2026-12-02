#!/usr/bin/env python3
"""Side-by-side montages: game top views vs the source plans/sketch."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path('/workspace/captures-site')
PLANS = Path('/workspace/plans')
LEC = Path('/workspace/captures-lec')

def font(size):
    for p in (
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
        '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
    ):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

F_TITLE = font(36)
F_CAPTION = font(22)

def fit(im, w, h, bg=(18, 22, 28)):
    im = im.convert('RGB')
    scale = min(w / im.width, h / im.height)
    nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (w, h), bg)
    canvas.paste(im, ((w - nw) // 2, (h - nh) // 2))
    return canvas

def panel(im, title, w, h, header=56, bg=(18, 22, 28)):
    canvas = Image.new('RGB', (w, h), bg)
    draw = ImageDraw.Draw(canvas)
    draw.text((24, 12), title, fill=(250, 202, 48), font=F_TITLE)
    canvas.paste(fit(im, w - 16, h - header - 8, bg), (8, header))
    return canvas

def pair(left_path, left_title, right_path, right_title, out_name, size=(2400, 1350)):
    w, h = size
    left = Image.open(left_path)
    right = Image.open(right_path)
    canvas = Image.new('RGB', (w, h), (12, 14, 18))
    hw, hh = w // 2, h
    canvas.paste(panel(left, left_title, hw, hh), (0, 0))
    canvas.paste(panel(right, right_title, hw, hh), (hw, 0))
    draw = ImageDraw.Draw(canvas)
    draw.line([(hw, 0), (hw, h)], fill=(80, 86, 94), width=2)
    dest = OUT / out_name
    canvas.save(dest, quality=92)
    print('wrote', dest, canvas.size)

def trio(paths_titles, out_name, size=(2700, 1000)):
    w, h = size
    n = len(paths_titles)
    pw = w // n
    canvas = Image.new('RGB', (w, h), (12, 14, 18))
    for i, (path, title) in enumerate(paths_titles):
        canvas.paste(panel(Image.open(path), title, pw, h, header=56), (i * pw, 0))
    dest = OUT / out_name
    canvas.save(dest, quality=92)
    print('wrote', dest, canvas.size)

def main():
    pair(
        PLANS / 'implantation-small.jpg', "Croquis d'implantation (Maxime)",
        OUT / 'site-vue-dessus.png', 'Vue du dessus — jeu',
        'comparaison-implantation.png', (2400, 1350),
    )
    pair(
        PLANS / 'lec-plan.png', 'Plan L.E.C. 3IR',
        LEC / 'lec-vue-dessus.png', 'Vue du dessus — LEC (sans toit)',
        'comparaison-lec.png', (2000, 1100),
    )
    pair(
        PLANS / 'distillation-55A.png', 'Plan 55 A Distillation',
        OUT / '55A-vue-dessus.png', 'Vue du dessus — 55 A',
        'comparaison-55A.png', (2400, 1100),
    )
    pair(
        PLANS / 'synthese-55B.png', 'Plan 55 B Synthèse',
        OUT / '55B-vue-dessus.png', 'Vue du dessus — 55 B',
        'comparaison-55B.png', (2400, 1200),
    )
    trio(
        [
            (PLANS / 'mixte1-53A.png', 'Plan Mixte 1 · 53 A'),
            (PLANS / 'mixte2-53.png', 'Plan Mixte 2 · 53 ST'),
            (OUT / 'mixtes-vue-dessus.png', 'Vue du dessus — mixtes 1 (g.) et 2 (d.)'),
        ],
        'comparaison-mixtes.png',
        (2700, 1000),
    )
    print('ok')

if __name__ == '__main__':
    main()
