# -*- coding: utf-8 -*-
"""首页唱片墙专用小图：docs/assets/covers 的 640 方图 → 256 方图（docs/assets/wall）。

为什么要单独一套：
  · 首页那面唱片墙是 6×22=132 个格子，每个格子都是一张**不同的**封面。
    直接用 640 原图，一次首页就要下 5.04 MB（845 张里挑 132 张，中位 36 KB），
    线上实测整面墙亮完要 5 秒左右 —— 用户体感就是「首页要转半天」。
  · 墙上的格子实际只占屏幕 100~160 px，滚轮推进后最多也就 400 px，
    640 的四倍像素量在这块屏幕上完全看不出来。
  · 缩到 256 后同样 132 张只要 0.94 MB（降 81%），显存占用从 216 MB 降到 34 MB，
    纹理上传也快得多。详情页的封套仍走 640 原图（那边显示宽 270×DPR2=540，256 会糊）。

用法：
    py -3.10 scripts/build_wall_assets.py            # 增量（已是最新的跳过）
    py -3.10 scripts/build_wall_assets.py --force    # 全部重做
输出：docs/assets/wall/<与 covers 相同的两级子目录>/<同名>.webp

幂等：产物比源图旧才重做，所以加歌后重跑只会补新图；同样输入产物字节一致，可入库。
"""
import os
import sys
import time

from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, 'docs', 'assets', 'covers')
OUT_DIR = os.path.join(ROOT, 'docs', 'assets', 'wall')

SIZE = 256          # 与前端 stage.js 的 TEX_SIZE 保持一致
QUALITY = 72
FORCE = '--force' in sys.argv


def main():
    if not os.path.isdir(SRC_DIR):
        raise SystemExit('找不到封面目录：%s' % SRC_DIR)

    todo, total_src = [], 0
    for dirpath, _dirs, names in os.walk(SRC_DIR):
        for fn in sorted(names):
            if not fn.lower().endswith('.webp'):
                continue
            src = os.path.join(dirpath, fn)
            rel = os.path.relpath(src, SRC_DIR)
            dst = os.path.join(OUT_DIR, rel)
            total_src += os.path.getsize(src)
            if FORCE or not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
                todo.append((src, dst))

    if not todo:
        print('已是最新，%d 张全部跳过' % _count(OUT_DIR))
        return

    done = 0
    out_bytes = 0
    t0 = time.time()
    for i, (src, dst) in enumerate(todo, 1):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with Image.open(src) as im:
            im = im.convert('RGB')
            # 封面本该是正方形，但个别源图不是 —— 居中裁成正方再缩，
            # 不能直接 resize：非正方形压成正方形会把专辑名拉变形。
            if im.width != im.height:
                side = min(im.width, im.height)
                im = ImageOps.fit(im, (side, side), Image.LANCZOS)
            if im.width > SIZE:
                im = im.resize((SIZE, SIZE), Image.LANCZOS)
            im.save(dst, 'WEBP', quality=QUALITY, method=6)
        done += 1
        out_bytes += os.path.getsize(dst)
        if i % 100 == 0:
            sys.stdout.write('  %d/%d …\n' % (i, len(todo)))
            sys.stdout.flush()

    print('完成 %d 张（%d 张已在最新状态），耗时 %.1f 秒'
          % (done, _count(OUT_DIR) - done, time.time() - t0))
    print('本次产出 %.2f MB（源图 %.2f MB，压缩比 %.1f%%）'
          % (out_bytes / 1048576, total_src / 1048576,
             100.0 * out_bytes / max(1, total_src)))


def _count(d):
    if not os.path.isdir(d):
        return 0
    return sum(1 for _dp, _dn, ns in os.walk(d) for f in ns if f.lower().endswith('.webp'))


if __name__ == '__main__':
    main()
