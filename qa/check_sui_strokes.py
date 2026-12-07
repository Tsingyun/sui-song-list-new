# -*- coding: utf-8 -*-
"""首页镂空 SUI 字形验收（2026-12-07）。

根因回顾：镂空字原来只从 fonts.googleapis.com 拉 Archivo Black，CDN 一波动就
掉回 Noto Sans SC —— 等宽直线字形描边后就是「CSS 硬画」的方格阶梯。本套件守住：
  A. 字体文件与产物存在、@font-face / preload 注入、CDN link 不再拉这两个字重
  B. 各 DPR 下描边宽度落在整数物理像素（2px 基准 + JS 对齐）
  C. 彻底阻断 Google Fonts 后 Archivo Black 仍加载，且渲染像素与联网时一致
  D. 页头镂空英文走本地 Oswald 700

运行：py -3.10 -X utf8 qa/check_sui_strokes.py
"""
import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402
from PIL import Image, ImageChops  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('镂空 SUI 字形（本地字体 + 整数像素描边）')
ROOT = sitelib.ROOT

FONT_DIR = os.path.join(ROOT, 'scripts', 'sitegen', 'assets', 'fonts')
DOCS_FONT = os.path.join(sitelib.DOCS, 'assets', 'fonts')
FILES = ['archivo-black-latin.woff2', 'oswald-700-latin.woff2']

# ── A. 静态产物 ────────────────────────────────────────────────────────────
for fn in FILES:
    src = os.path.join(FONT_DIR, fn)
    ok = os.path.isfile(src) and open(src, 'rb').read(4) == b'wOF2'
    R.ok(ok, '源字体存在且是 woff2：' + fn,
         '%d bytes' % (os.path.getsize(src) if os.path.isfile(src) else -1))
    dst = os.path.join(DOCS_FONT, fn)
    R.ok(os.path.isfile(dst), '产物已发布：docs/assets/fonts/' + fn)

html = open(os.path.join(sitelib.DOCS, 'index.html'), encoding='utf-8').read()
R.ok("src: url('assets/fonts/archivo-black-latin.woff2') format('woff2')" in html,
     '产物注入本地 Archivo Black @font-face')
R.ok("src: url('assets/fonts/oswald-700-latin.woff2') format('woff2')" in html,
     '产物注入本地 Oswald 700 @font-face')
R.ok(html.count('rel="preload" href="assets/fonts/') == 2,
     '两个镂空字字体都 preload（避免首帧掉回 Noto Sans）')
cdn = [l for l in html.splitlines() if 'fonts.googleapis.com/css2' in l]
R.ok(len(cdn) == 1 and 'Archivo+Black' not in cdn[0] and 'Oswald:wght@400;500;600;700' not in cdn[0],
     'CDN link 不再重复拉 Archivo Black / Oswald 700')

# ── B. 各 DPR 描边对齐 ─────────────────────────────────────────────────────
STROKE_JS = """() => {
  var i = document.querySelector('.stage-title .t-b i');
  var cs = getComputedStyle(i);
  return {
    dpr: devicePixelRatio,
    cssWidth: parseFloat(cs.webkitTextStrokeWidth),
    rootVar: parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--stroke-lg')),
    family: cs.fontFamily,
    weight: cs.fontWeight,
    color: cs.webkitTextStrokeColor,
    transform: getComputedStyle(document.querySelector('.stage-title')).transform
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    for dpr, css_expect in ((1, 2.0), (1.25, 2.4), (1.5, 2.0), (2, 2.0)):
        pg = b.new_page(viewport={'width': 1200, 'height': 800}, device_scale_factor=dpr)
        pg.goto(URL + '#/', wait_until='load')
        pg.wait_for_selector('.stage-title .t-b i', timeout=20000)
        pg.evaluate('() => document.fonts.ready')
        pg.wait_for_timeout(400)
        v = pg.evaluate(STROKE_JS)
        dev = v['cssWidth'] * dpr
        R.ok(abs(v['cssWidth'] - css_expect) < 0.02,
             'DPR %s：CSS 描边 %spx（预期 %spx）' % (dpr, v['cssWidth'], css_expect))
        R.ok(abs(dev - round(dev)) < 0.03,
             'DPR %s：描边落在整数物理像素（%.2f dev px）' % (dpr, dev))
        if dpr == 1:
            R.ok(v['family'].startswith('"Archivo Black"'),
                 '字形首选 Archivo Black', v['family'][:60])
            R.ok(v['weight'] == '400', 'Archivo Black 显式 400（无合成伪粗体）')
            R.ok(v['transform'] in ('none', 'matrix(1, 0, 0, 1, 0, 0)'),
                 '标题变换归位（scale=1，描边不被二次缩放）', v['transform'])
        pg.close()

    # ── C. 阻断 CDN 后仍用本地字体 ─────────────────────────────────────────
    # 固定成纯黑底 + 关动画，才能把两次截图逐像素对比（封面背景会一直转）
    FLAT = """html,body,.stage{background:#000!important}
    .stage-canvas,.stage-fallback,.stage-vignette,.hud-top,.hud-bottom,
    .stage-cue,.t-a,.t-sub{display:none!important}
    .stage-hud{padding:0!important;align-items:center!important;justify-content:center!important}
    .stage-title{transform:none!important;opacity:1!important;margin:0!important}
    .stage-title .t-b i{animation:none!important;color:transparent!important;
      -webkit-text-stroke-color:#fff!important;font-size:200px!important}"""

    def shot(block_cdn):
        pg = b.new_page(viewport={'width': 900, 'height': 500}, device_scale_factor=1)
        local_hits = []
        pg.on('response', lambda r: local_hits.append(r.url)
              if 'assets/fonts/archivo-black-latin.woff2' in r.url else None)
        if block_cdn:
            pg.route('**fonts.googleapis.com/**', lambda route: route.abort())
            pg.route('**fonts.gstatic.com/**', lambda route: route.abort())
        pg.goto(URL + '#/', wait_until='load')
        pg.wait_for_selector('.stage-title .t-b i', timeout=20000)
        pg.evaluate('() => document.fonts.ready')
        pg.add_style_tag(content=FLAT)
        pg.wait_for_timeout(500)
        state = pg.evaluate("""() => ({
          ok: document.fonts.check('400 100px "Archivo Black"'),
          faces: Array.from(document.fonts).filter(f => f.family === 'Archivo Black')
                      .map(f => f.status)
        })""")
        png = pg.query_selector('.stage-title .t-b i:first-child').screenshot()
        pg.close()
        return state, local_hits, Image.open(io.BytesIO(png)).convert('RGB')

    online, online_hits, online_img = shot(False)
    offline, offline_hits, offline_img = shot(True)
    R.ok(online['ok'] and 'loaded' in online['faces'],
         '联网时 Archivo Black 已加载', str(online))
    R.ok(offline['ok'] and 'loaded' in offline['faces'],
         '阻断 Google Fonts 后 Archivo Black 仍加载', str(offline))
    R.ok(bool(offline_hits), '阻断时字体请求来自本地 assets/fonts/')
    if online_img.size == offline_img.size:
        diff = ImageChops.difference(online_img, offline_img)
        bbox = diff.getbbox()
        total = online_img.width * online_img.height
        changed = sum(1 for px in diff.getdata() if px != (0, 0, 0))
        R.ok(bbox is None or changed / total < 0.001,
             '阻断 CDN 前后 S 字形逐像素一致',
             '变化 %d / %d px' % (changed, total))
    else:
        R.ok(False, '阻断 CDN 前后截图同尺寸',
             '%s vs %s' % (online_img.size, offline_img.size))

    # ── D. 页头镂空英文同样走本地 Oswald 700 ───────────────────────────────
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    pg.goto(URL + '#/songs', wait_until='load')
    pg.wait_for_selector('.pgh-title .t-stroke', timeout=20000)
    pg.evaluate('() => document.fonts.ready')
    v = pg.evaluate("""() => {
      var e = document.querySelector('.pgh-title .t-stroke');
      var cs = getComputedStyle(e);
      return { family: cs.fontFamily, weight: cs.fontWeight,
               oswald: document.fonts.check('700 100px "Oswald"') };
    }""")
    R.ok(v['oswald'] and v['weight'] == '700',
         '页头镂空英文用 Oswald 700（本地 @font-face）', str(v))
    pg.close()
    b.close()

if not R.summary():
    sys.exit(1)
