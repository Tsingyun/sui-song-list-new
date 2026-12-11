# -*- coding: utf-8 -*-
"""像素实测：封面墙在画面里的左右留白（不依赖任何内部投影推断）。"""
import sys
from PIL import Image

for p, dpr, cssw in [('qa/_shots/v5-museum-full.png', 1.5, 1600),
                     ('qa/_shots/v5-museum-m.png', 2.0, 390)]:
    im = Image.open(p).convert('RGB')
    W, H = im.size
    px = im.load()
    y0, y1 = int(0.18 * H), int(0.78 * H)
    rows = list(range(y0, y1, 4))
    def ink(x):
        n = 0
        for y in rows:
            r, g, b = px[x, y]
            if r + g + b > 105:
                n += 1
        return n
    need = len(rows) * 0.18
    first = next((i for i in range(W) if ink(i) >= need), None)
    last = next((i for i in range(W - 1, -1, -1) if ink(i) >= need), None)
    print('%-28s cssW=%d  left=%.0f  right=%.0f' % (
        p.split('/')[-1], cssw, first / dpr, (W - 1 - last) / dpr))
