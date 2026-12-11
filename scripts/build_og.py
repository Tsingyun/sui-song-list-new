# -*- coding: utf-8 -*-
"""生成社交分享大图 docs/assets/og.jpg（1200×630）。

为什么要有它：站点是 hash 路由的单页，任何社交平台抓到的都是同一个
`https://suijisui.uk/`，只会显示这张图 + 标题。没有它的时候，分享出去的
就是一张空白卡片 —— 这是「分享出去体面」的最低成本解法。

做法：用唱片墙里已有的 256px 缩略图拼一面墙，左侧压一层渐变把文字区留白，
再把真实统计数字印上去。**数字不写死**，从 sitegen.datalayer 现算
（data/song_data.json 里的 stats 块是历史快照，已经过期）。

依赖 Pillow（系统默认 python 没有），用装了 Pillow 的解释器跑：
    <python-with-pillow> scripts/build_og.py
构建流程不会自动调用它（build_site.py 只用标准库），数据大改后手动重跑一次即可。
"""
import io
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    raise SystemExit('需要 Pillow：请用 Python310 运行本脚本')

W, H = 1200, 630
BG = (11, 10, 9)
GOLD = (201, 167, 108)
ACCENT = (217, 84, 74)
INK = (241, 235, 223)
DIM = (150, 143, 132)
FAINT = (92, 88, 82)

WALL = os.path.join(ROOT, 'docs', 'assets', 'wall')
OUT = os.path.join(ROOT, 'docs', 'assets', 'og.jpg')


def font_candidates():
    """CJK 字体：优先思源/微软雅黑，找不到就明确报错而不是画一堆方块。"""
    win = os.environ.get('WINDIR', 'C:/Windows')
    bold = [os.path.join(win, 'Fonts', 'msyhbd.ttc'),
            os.path.join(win, 'Fonts', 'SourceHanSansSC-Bold.otf')]
    reg = [os.path.join(win, 'Fonts', 'msyh.ttc'),
           os.path.join(win, 'Fonts', 'SourceHanSansSC-Regular.otf')]
    b = next((p for p in bold if os.path.exists(p)), None)
    r = next((p for p in reg if os.path.exists(p)), None)
    if not b or not r:
        raise SystemExit('找不到可用的中文字体（需要 msyhbd.ttc / msyh.ttc）')
    return b, r


def stats():
    """和站点同源：datalayer 现算的那一份，不是 song_data.json 的历史快照。"""
    from sitegen import datalayer
    payload = datalayer.build_song_payload()
    st = payload['stats']
    return st


def wall_files(n):
    """从唱片墙里等距抽 n 张（确定性，每次构建同一张图）。"""
    files = []
    for d in sorted(os.listdir(WALL)):
        sub = os.path.join(WALL, d)
        if not os.path.isdir(sub):
            continue
        for fn in sorted(os.listdir(sub)):
            if fn.endswith('.webp'):
                files.append(os.path.join(sub, fn))
    if not files:
        raise SystemExit('唱片墙为空：先跑 scripts/build_wall_assets.py')
    step = max(1, len(files) // n)
    picked = files[::step][:n]
    random.Random(7).shuffle(picked)     # 固定种子：每次一样的排布
    return picked


def build():
    st = stats()
    fb, fr = font_candidates()
    img = Image.new('RGB', (W, H), BG)
    draw = ImageDraw.Draw(img)

    # ── 右侧唱片墙：4 列 × 4 行，上下左右都溢出画布 ──
    # 溢出是刻意的：一块「框在画面里的小方阵」看起来像贴图，
    # 只有让墙从边缘延伸出去，才像是从一个真实展厅里取景。
    cols, rows = 4, 4
    tile, gap = 168, 12
    wall_w = cols * tile + (cols - 1) * gap
    x0 = W - wall_w + 44
    y0 = -40
    covers = wall_files(cols * rows)
    for i, path in enumerate(covers):
        r, c = divmod(i, cols)
        try:
            im = Image.open(path).convert('RGB')
        except Exception:
            continue
        im = im.resize((tile, tile), Image.LANCZOS)
        # 缩略图原样贴，稍微压暗一点，免得抢标题
        im = Image.eval(im, lambda v: int(v * 0.86))
        img.paste(im, (x0 + c * (tile + gap), y0 + r * (tile + gap)))

    # 墙在画面里要「沉进黑场」：左侧整片压黑给文字，上下也收一点
    scrim = Image.new('L', (W, H), 0)
    sd = ImageDraw.Draw(scrim)
    for x in range(0, 820):
        a = int(255 * min(1.0, max(0.0, (820 - x) / 200.0)) ** 1.5)
        sd.line([(x, 0), (x, H)], fill=a)
    black = Image.new('RGB', (W, H), BG)
    img.paste(black, (0, 0), scrim)

    vg = Image.new('L', (W, H), 0)
    vd = ImageDraw.Draw(vg)
    for y in range(H):
        a = int(150 * (max(0.0, (y - H * 0.78) / (H * 0.22)) ** 1.6))
        vd.line([(0, y), (W, y)], fill=a)
    img.paste(black, (0, 0), vg)

    draw = ImageDraw.Draw(img)

    # ── 左侧文字 ──
    f_kick = ImageFont.truetype(fb, 21)
    f_title = ImageFont.truetype(fb, 68)
    f_sub = ImageFont.truetype(fb, 25)
    f_num = ImageFont.truetype(fb, 32)
    f_small = ImageFont.truetype(fr, 19)

    x = 74
    # 顶部小标：一条绯红短线 + 全大写说明
    draw.line([(x, 116), (x + 34, 116)], fill=ACCENT, width=2)
    draw.text((x + 48, 102), 'SUI · SONG ARCHIVE', font=f_kick, fill=GOLD)

    draw.text((x, 152), '岁己SUI', font=f_title, fill=INK)
    draw.text((x, 234), '歌单档案', font=f_title, fill=(255, 255, 255))

    # 三格真数据（窄间距，全部落在左侧黑场里）
    cells = [('首收录', st['total']), ('次演唱', st['performances']), ('场直播', st['days'])]
    cy = 352
    for i, (label, val) in enumerate(cells):
        cx = x + i * 142
        draw.text((cx, cy), '{:,}'.format(val), font=f_num, fill=INK)
        draw.text((cx, cy + 44), label, font=f_small, fill=FAINT)
        if i:
            draw.line([(cx - 26, cy + 2), (cx - 26, cy + 64)], fill=(38, 36, 34), width=1)

    draw.text((x, 470), '演唱记录 · 录播片段 · 数据洞察 · 点歌统计',
              font=f_sub, fill=DIM)
    draw.line([(x, 534), (440, 534)], fill=(34, 32, 30), width=1)
    draw.text((x, 556), 'suijisui.uk', font=f_kick, fill=GOLD)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.save(OUT, 'JPEG', quality=86, optimize=True, progressive=True)
    print('Written: %s (%.1f KB) %dx%d' % (OUT, os.path.getsize(OUT) / 1024, W, H))
    print('数据：%s 首 / %s 次 / %s 场' % (st['total'], st['performances'], st['days']))


if __name__ == '__main__':
    build()
