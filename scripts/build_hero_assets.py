# -*- coding: utf-8 -*-
"""首页立绘资源处理：透明底源图 → docs 用的 WebP（裁到人物 + 控体积）。

原则：
  · **只用透明底源图**（RGBA/LA 且确实含透明像素）。白底 JPG 不抠图、直接跳过，
    免得边缘发白、裙子误抠；需要它们时请先导出带透明通道的 PNG。
  · 按 alpha 包围盒裁到人物 —— 部分源图是 2560×1361 的超宽画幅（人物只占中间一条），
    而主视觉是 1080×2338 的竖构图，不裁会缩得很小。
  · 限高 1600px（显示尺寸 274×593，2x 屏足够），压成 WebP q=82 控体积。

用法：
    py -3.10 scripts/build_hero_assets.py [源图目录]
    源图目录也可用环境变量 HERO_SRC_DIR 给；都不给则读 assets/hero-src/
输出：scripts/sitegen/assets/hero/hero-01.webp …
源清单与顺序见下方 SOURCES —— 顺序即前端轮换顺序；跳过项会明确打印。
"""
import hashlib
import os
import sys

from PIL import Image, ImageFilter

# 源图目录**不写死在本机绝对路径**里（本文件进公开仓库，路径会暴露本机目录结构）。
# 按顺序取值：命令行参数 → 环境变量 HERO_SRC_DIR → 仓库内的 assets/hero-src/。
#   py -3.10 scripts/build_hero_assets.py "D:\某处\岁己立绘"
#   set HERO_SRC_DIR=D:\某处\岁己立绘
SRC_DIR = (sys.argv[1] if len(sys.argv) > 1
           else os.environ.get('HERO_SRC_DIR')
           or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sitegen', 'assets', 'hero-src'))
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sitegen', 'assets', 'hero')

# 轮换顺序 = 本清单顺序（与首页 HERO_ART 一一对应，只在此处维护）
# 前两张是 2026-12-05 定下的首页主视觉（首页立绘只在这两张之间轮换）：
#   · 38d804… = 完整全身立绘，透明底，正常裁切 —— 首屏用它，正式的舞台站位
#   · 83cc58… = 半身像（到腰腹，带头顶金色光环），**本身就是透明底**，不用抠图，
#               只有底部被画布切断，需要 SOFT_EDGE 做柔和渐隐
# 第三位的 2f57ee… 是上一版半身特写（下半截白色画布，需去白底），保留为候选。
SOURCES = [
    '38d804a32ec2ebc23c2efe03f1e7940b1954091502.png',
    '83cc580f28feabc6c5ebc6faacd0200f1954091502.png',
    '2f57eebfa0fabcda0251c903b0a1f8271954091502.png',
    '956657085646372901_02@original.png',
    'IMG_3824.JPG',
    'IMG_3823.JPG',
    'IMG_3822.JPG',
    'IMG_3510.JPG',
    'IMG_3511.JPG',
    'IMG_3512.JPG',
    'IMG_3513.JPG',
    'IMG_3514.JPG',
    'IMG_3515.JPG',
    'a0fb9070-088f-4f5c-a746-fc84b3d4c6e2.JPG',
    'IMG_5249.JPG',
    'IMG_5248.JPG',
    'IMG_6224.JPG',
    '875999188965392388_00@original.png',
    '1163224340925251591_100@repost.png',
    '875999188965392388_03@original.png',
    '956657085646372901_00@original.png',
    '956657085646372901_01@original.png',
    '1096585956236984324_03@original.png',
    '875999188965392388_01@original.png',
    '875999188965392388_04@original.png',
    'a215c9ad09ee4a8d05bdb732058d3c311954091502.png',
    'af00f5f3dfbe9924b94726b9b66fc8671954091502.png',
    '875999188965392388_05@original.png',
    '1096585956236984324_02@original.png',
    '1103630179351134211_00@original.png',
    'IMG_0215.JPG',
    '875999188965392388_02@original.png',
    '23159e4f8895787a3a61f26c650a4c901954091502.png',
    '1204411539697696776_100@repost.png',
    '735789401927319640_04@original.png',
]

MAX_H = 1600          # 输出最大高度（显示 593px @2x，留足余量）
MAX_W = 1200
ALPHA_MIN = 250       # alpha 最小值低于此值才算「确实带透明通道」

# 柔和收边：只给「下半截是白色画布、被硬生生切断」的源图用。
# 半身特写没有腿，原样贴到舞台上会露出一条白底横断面 + 两侧白边。
# 处理办法是**不抠图**（这类插画白衬衫/白发与白底同色，硬抠必破），
# 改成四边羽化 + 底部渐隐 —— 人物从暗场里浮出来，看不出是被裁掉的。
#   side    左右羽化宽度（占画面宽的比例）
#   bottom  底部渐隐高度（占画面高的比例）
#   power   渐隐曲线指数，>1 时尾部更快收干，避免底部拖一条灰雾
SOFT_EDGE = {
    # 半身像：用户直接导出的透明底 PNG，不用抠图，只做底部渐隐。
    '83cc580f28feabc6c5ebc6faacd0200f1954091502.png': {'side': 0.0, 'bottom': 0.10, 'power': 1.0,
                                                      'cut_white': False},
    # 上一版半身特写：下半截是白色画布，必须先去白底再渐隐。
    '2f57eebfa0fabcda0251c903b0a1f8271954091502.png': {'side': 0.022, 'bottom': 0.16, 'power': 1.0,
                                                      'cut_white': True},
}


def _alpha_bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()


def _is_transparent(im):
    if im.mode not in ('RGBA', 'LA') and not (im.mode == 'P' and 'transparency' in im.info):
        return False
    return im.convert('RGBA').getchannel('A').getextrema()[0] < ALPHA_MIN


def _soft_edge(im, side, bottom, power, band=0.86, cut_white=True):
    """半身像的收边：底部渐隐（可选去白底 → 底部带清浅色 → 反白底混合）。

    `cut_white=False` 用于**本来就是透明底**的源图：跳过去背景那一段，
    只做底部渐隐与侧边羽化。已经透明底的图再去「抠」是危险的 ——
    它的白衣服本身就是不透明内容，按颜色判据会把衣服挖空。

    `cut_white=True` 用于「下半截是白色画布」的图。这时必须真的去白底，
    只做羽化会把白色画布化成一团**发光的白雾**，在深色舞台上比硬切更扎眼。
    怎么区分「白底」和「白衣服」：
      · 局部方差 —— 白底是平面（9×9 邻域标准差≈0），衣料白有笔触与褶皱；
      · 连通性 —— 只吃与画面四边 / 原图已透明区连通的那一片，
        衣服被线稿围住，不与外界连通。
    底部渐隐带里的背景碎片被手臂隔开、不与外界连通，所以那一带额外放宽：
    只要是「平坦 + 高亮」一律当背景（那里本来就要淡成透明，清了更干净）。
    """
    import numpy as np

    rgb = np.asarray(im.convert('RGBA'))[:, :, :3].copy()
    alpha = np.asarray(im.convert('RGBA'))[:, :, 3].copy()
    h, w = alpha.shape

    rgb_f = rgb.astype(np.float32)
    if cut_white:
        import cv2
        from scipy import ndimage

        lo = rgb.min(axis=2).astype(np.float32)
        hi = rgb.max(axis=2).astype(np.float32)
        gray = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
        k = 9
        mean = cv2.blur(gray, (k, k))
        sq = cv2.blur(gray * gray, (k, k))
        std = np.sqrt(np.maximum(sq - mean * mean, 0))

        cand = (std <= 3.2) & (lo >= 226) & ((hi - lo) <= 30)
        seeds = np.zeros_like(cand)
        seeds[0, :] = seeds[-1, :] = True
        seeds[:, 0] = seeds[:, -1] = True
        seeds |= (alpha <= 8)
        lab, _ = ndimage.label(cand | (alpha <= 8))
        hit = np.unique(lab[seeds])
        hit = hit[hit > 0]
        bg = np.isin(lab, hit)

        band_mask = np.zeros((h, 1), dtype=bool)
        band_mask[int(h * band):] = True
        bg |= (cand & band_mask)
        alpha[bg] = 0

        # 反白底混合：半透明边缘按「与白底混合」反解，去掉一圈白毛边
        a01 = np.clip(alpha.astype(np.float32) / 255.0, 0.0, 1.0)
        kk = np.clip(a01, 0.35, 1.0)[..., None]
        rgb_f = np.clip((rgb.astype(np.float32) - (1 - kk) * 255.0) / kk, 0, 255)

    # 底部渐隐（smoothstep 的 power 次方，尾部收干）
    ys = np.arange(h, dtype=np.float32)[:, None]
    y0 = float(h) * (1.0 - bottom)
    tb = np.clip((ys - y0) / max(1.0, float(h) - y0), 0.0, 1.0)
    k_bottom = (tb * tb * (3.0 - 2.0 * tb)) ** power
    al = alpha.astype(np.float32) * (1.0 - k_bottom)

    # 左右侧边极窄羽化：吃掉人物外侧那一细条白边
    xs = np.arange(w, dtype=np.float32)[None, :]
    sw = max(1.0, float(w) * side)
    tl = np.clip(xs / sw, 0.0, 1.0)
    tr = np.clip((float(w - 1) - xs) / sw, 0.0, 1.0)
    al *= (tl * tl * (3.0 - 2.0 * tl)) * (tr * tr * (3.0 - 2.0 * tr))

    out = np.dstack([rgb_f, al])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')


def process(path, soft=None):
    im = Image.open(path)
    if not _is_transparent(im):
        return None
    im = im.convert('RGBA')

    box = _alpha_bbox(im)
    if not box:
        return None
    pad_x = max(4, int((box[2] - box[0]) * 0.01))
    pad_y = max(4, int((box[3] - box[1]) * 0.01))
    box = (max(0, box[0] - pad_x), max(0, box[1] - pad_y),
           min(im.width, box[2] + pad_x), min(im.height, box[3] + pad_y))
    im = im.crop(box)

    # 羽化放在裁切之后：渐隐比例要按「人物实际占的画面」算，
    # 按原图算会把边缘留白也算进去，渐隐区就跑偏了。
    if soft:
        im = _soft_edge(im, soft.get('side', 0.02), soft.get('bottom', 0.2),
                        soft.get('power', 1.5), soft.get('band', 0.86),
                        soft.get('cut_white', True))

    scale = min(MAX_H / im.height, MAX_W / im.width, 1.0)
    if scale < 1.0:
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))),
                       Image.LANCZOS)
    return im


def main():
    if not os.path.isdir(SRC_DIR):
        print('源图目录不存在：%s' % SRC_DIR)
        print('请用命令行参数或环境变量 HERO_SRC_DIR 指定（见文件头「用法」）。')
        return 2
    os.makedirs(OUT_DIR, exist_ok=True)
    # 清掉旧产物，保证编号与清单严格对应（本目录只放生成品）
    for f in os.listdir(OUT_DIR):
        if f.startswith('hero-') and f.endswith('.webp'):
            os.remove(os.path.join(OUT_DIR, f))

    seen = {}
    written = []
    skipped = []
    idx = 0
    for name in SOURCES:
        path = os.path.join(SRC_DIR, name)
        if not os.path.exists(path):
            skipped.append((name, '文件不存在'))
            continue
        digest = hashlib.md5(open(path, 'rb').read()).hexdigest()
        if digest in seen:
            skipped.append((name, '与 %s 完全相同' % seen[digest]))
            continue
        im = process(path, SOFT_EDGE.get(name))
        if im is None:
            skipped.append((name, '非透明底（白底图，按要求不使用）'))
            continue
        seen[digest] = name
        idx += 1
        out = os.path.join(OUT_DIR, 'hero-%02d.webp' % idx)
        im.save(out, 'WEBP', quality=82, method=6)
        kb = os.path.getsize(out) // 1024
        written.append((('hero-%02d.webp' % idx), name, im.size, kb))
        print('%-14s <- %-42s %5dx%-5d %4dKB' % (os.path.basename(out), name, im.size[0], im.size[1], kb))

    if skipped:
        print('\n跳过 %d 张：' % len(skipped))
        for n, why in skipped:
            print('  - %-42s %s' % (n, why))
    print('\n共写出 %d 张，合计 %d KB' % (len(written), sum(w[3] for w in written)))
    if written:
        print('最大单张：%s %dKB' % max(((w[0], w[3]) for w in written), key=lambda t: t[1]))


if __name__ == '__main__':
    sys.exit(main())
