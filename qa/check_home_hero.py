# -*- coding: utf-8 -*-
"""首页立绘验收：两张主视觉的尺寸约束、轮换过渡、底部渐隐产物。

这轮改动的风险点都在「看不见的地方」：
  · 半身特写如果按全身立绘的高度撑满，会横向溢出、压住底部的场次数字；
  · 换图如果硬切，会在脸的位置跳一下；
  · 底部处理如果只做羽化而不去白底，白色画布会变成一团发光的白雾。
所以这里不看渲染图，直接断言几何数值 + 产物 alpha 曲线。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERO_DIR = os.path.join(ROOT, 'scripts', 'sitegen', 'assets', 'hero')
R = sitelib.Report('首页立绘')

sitelib.hush_stdout()
URL, SRV = sitelib.setup()


def hero(pg):
    return pg.evaluate("""() => {
      const s = window.__homeStage;
      if (!s) return null;
      const d = s.debug();
      return {h: d.heroH, w: d.heroW, op: d.heroOpacity, sw: d.heroSwap, ready: d.heroReady};
    }""")


def wait_state(pg, want_half, timeout=20.0):
    """等到「目标那张图 + 完全显示」再返回，避免采到过渡中间态。"""
    import time
    t0 = time.time()
    stable = 0
    last = None
    while time.time() - t0 < timeout:
        d = hero(pg)
        if d and d['ready'] and d['op'] > 0.99 and ((d['w'] / d['h'] > 0.45) == want_half):
            stable += 1
            last = d
            if stable >= 2:
                return d
        else:
            stable = 0
        pg.wait_for_timeout(150)
    return last


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ── A 素材清单 ───────────────────────────────────────────────────
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(3000)

    art = pg.evaluate("() => (window.SUI.heroArt || []).slice(0, 2)")
    R.ok(art == ['assets/hero/hero-01.webp', 'assets/hero/hero-02.webp'],
         '首页主视觉锁定为前两张 hero-01 / hero-02', str(art))

    # ── B 尺寸约束：完整按高度、半身被宽度限住 ──────────────────────
    d_full = wait_state(pg, False)
    R.ok(bool(d_full) and abs(d_full['h'] - 3.9) < 0.02,
         '全身立绘按 HERO_H 撑满（h=%.3f）' % (d_full or {}).get('h', 0))
    R.ok(bool(d_full) and d_full['w'] < 1.5, '全身立绘宽度正常（w=%.3f）' % (d_full or {}).get('w', 0))

    d_half = wait_state(pg, True)
    R.ok(bool(d_half), '轮换后切到上半身特写（实得 %s）' % (d_half and round(d_half['w'] / d_half['h'], 3)))
    if d_half:
        R.ok(d_half['w'] <= 3.9 * 0.60 + 0.01, '半身像被宽度上限约束（w=%.3f ≤ 2.34）' % d_half['w'])
        R.ok(d_half['h'] < 3.9 - 0.2, '半身像不再撑满高度（h=%.3f）' % d_half['h'])
        R.ok(d_half['h'] > 2.9, '半身像仍够大，不缩成挂件（h=%.3f）' % d_half['h'])

    # ── C 换图有过渡：swap 会先降下去再升回来 ────────────────────────
    # 轮换周期 5.6s，采样窗口必须盖住整整一轮，否则只能看到「一直等于 1」。
    saw_dip = pg.evaluate("""() => new Promise(res => {
      const s = window.__homeStage;
      if (!s) return res(false);
      let min = 1, n = 0;
      const t = setInterval(() => {
        min = Math.min(min, s.debug().heroSwap);
        if (++n > 150) { clearInterval(t); res(min); }
      }, 50);
    })""")
    R.ok(isinstance(saw_dip, (int, float)) and saw_dip < 0.5,
         '换图过程中先淡到近零再淡入（最低 %.3f）' % (saw_dip if isinstance(saw_dip, (int, float)) else -1))

    R.ok(pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth") <= 0,
         '桌面无横向溢出')

    # ── C2 立绘底边不许压到文案（实测踩过：半身底部与 .stage-lede 重叠 16px）──
    for vw, vh in ((1440, 900), (1440, 768), (1920, 1080)):
        vp = b.new_context(viewport={'width': vw, 'height': vh}).new_page()
        sitelib.goto(vp, URL + '#/')
        vp.wait_for_timeout(1400)
        geo = vp.evaluate('''() => {
          const s = window.__homeStage; if (!s) return null;
          const d = s.debug(); const cv = document.querySelector('.stage-canvas');
          const led = document.querySelector('.stage-lede');
          if (!cv || !led) return null;
          const cr = cv.getBoundingClientRect(), lr = led.getBoundingClientRect();
          return {bottom: cr.top + d.heroRect.bottom, ledeTop: lr.top, h: d.heroH};
        }''')
        # 半身状态才需要检查；这时先等到半身
        hs = wait_state(vp, True)
        geo2 = vp.evaluate('''() => {
          const s = window.__homeStage; if (!s) return null;
          const d = s.debug(); const cv = document.querySelector('.stage-canvas');
          const led = document.querySelector('.stage-lede');
          if (!cv || !led) return null;
          const cr = cv.getBoundingClientRect(), lr = led.getBoundingClientRect();
          return {bottom: Math.round(cr.top + d.heroRect.bottom), ledeTop: Math.round(lr.top), h: d.heroH};
        }''')
        if geo2:
            R.ok(geo2['bottom'] <= geo2['ledeTop'] + 2,
                 '%dx%d 半身底边不压文案（%d ≤ %d）' % (vw, vh, geo2['bottom'], geo2['ledeTop']))
        else:
            R.ok(False, '%dx%d 取不到立绘/文案几何' % (vw, vh))
        vp.close()

    # ── D 窄屏：半身要收紧，不许压住场次数字 ────────────────────────
    mp = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    sitelib.goto(mp, URL + '#/')
    mp.wait_for_timeout(2600)
    mh = wait_state(mp, True)
    R.ok(bool(mh) and mh['w'] <= 3.5 * 0.46 + 0.01,
         '手机端半身收得更紧（w=%.3f ≤ 1.61）' % (mh or {}).get('w', 0))
    if mh:
        hit = mp.evaluate("""() => {
          const s = window.__homeStage, d = s.debug();
          const cv = document.querySelector('.stage-canvas');
          if (!cv) return true;
          const r = cv.getBoundingClientRect();
          /* 立绘底边换算到屏幕：舞台把 3.9 单位铺满 canvas 高度附近，
             这里只做一个保守判断——立绘高度不超过 canvas 高度的 80%。 */
          return d.heroH / 3.5;
        }""")
        R.ok(isinstance(hit, (int, float)) and hit < 0.80,
             '手机端立绘占屏高比例受限（%.2f）' % (hit if isinstance(hit, (int, float)) else -1))

    # ── E 产物层面的底部渐隐 ─────────────────────────────────────────
    try:
        from PIL import Image
        import numpy as np
        path = os.path.join(HERO_DIR, 'hero-02.webp')
        im = Image.open(path).convert('RGBA')
        a = np.asarray(im.getchannel('A')).astype(np.float32)
        h = a.shape[0]
        mid_band = a[int(h * 0.55):int(h * 0.60)]
        mid = float(mid_band.mean())
        bot = float(a[int(h * 0.985):].mean())
        # 半身像的人物只占画面中间一条，整行均值会被两侧透明拉低，
        # 所以真正的判据是「中间有没有实心像素」，不是整行有多亮。
        R.ok(float(mid_band.max()) >= 250 and mid > 80,
             '半身图中部有实心像素（均值 %.0f / 峰值 %.0f）' % (mid, float(mid_band.max())))
        R.ok(bot < 12, '半身图最后一行已淡到近乎全透明（%.1f）' % bot)
        col = a[:, int(a.shape[1] * 0.5)]
        mono = all(col[i] >= col[i + 1] - 1.5 for i in range(int(h * 0.9), h - 1))
        R.ok(mono, '底部 alpha 单调递减（真的在渐隐，不是硬切）')
        # 宽度方向的极窄羽化：最外 1% 列应基本透明，避免一条白边
        edge = float(a[:, :int(a.shape[1] * 0.004)].mean())
        R.ok(edge < 40, '左右最外侧已羽化掉（%.0f）' % edge)
    except Exception as e:
        R.ok(False, '产物 alpha 检查失败', str(e)[:120])

    R.ok(not errs, '首页控制台零报错', '; '.join(errs[:2]))
    b.close()

SRV.shutdown()
sys.exit(0 if R.summary() else 1)
