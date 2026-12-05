# -*- coding: utf-8 -*-
"""歌曲详情页封面验收：封套形状、分辨率上限、三栏几何、灯箱、无封面回退。

这轮改动的风险点：
  · 封套一旦被拉伸/裁切，又会退回「横条里露一条」的老样子；
  · 显示宽超过源图（640）就是拿小图放大 —— 用户抱怨的正是这个；
  · 三栏（封套 / 展签 / 字段表）如果顶部或底部不齐，整块会散；
  · 灯箱若把图拉过 640，等于把「糊」搬到弹层里；
  · 没有封面的 326 首要能干净地退回原来的指标条，不能空出个洞。
所以这里断几何数值与 DOM 事实，不看渲染图。
"""
import os
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('详情页封面')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

SRC_MAX = 640        # 产物规格：docs/assets/covers 全是 640×640 WebP


def open_song(pg, name, settle=1200):
    sitelib.goto(pg, URL + '#/song/' + urllib.parse.quote(name))
    pg.wait_for_timeout(settle)


GEO = """() => {
  const a = document.querySelector('.pg-album');
  if (!a) return {missing: true, kpi: !!document.querySelector('.pg-main > .kpi'),
                  band: !!document.querySelector('.pg-art-band'),
                  scrollW: document.documentElement.scrollWidth,
                  clientW: document.documentElement.clientWidth};
  const cv = a.querySelector('.alb-cover');
  const img = a.querySelector('.alb-img');
  const st = a.querySelector('.alb-stats');
  const nm = a.querySelector('.alb-name');
  const cr = cv.getBoundingClientRect();
  const sr = st ? st.getBoundingClientRect() : null;
  return {
    w: Math.round(cr.width), h: Math.round(cr.height),
    top: Math.round(cr.top), bottom: Math.round(cr.bottom),
    statsTop: sr ? Math.round(sr.top) : null,
    statsBottom: sr ? Math.round(sr.bottom) : null,
    rows: st ? st.children.length : 0,
    natural: img ? [img.naturalWidth, img.naturalHeight] : null,
    alt: img ? (img.getAttribute('alt') || '') : '',
    album: nm ? nm.textContent.trim() : '',
    dpr: window.devicePixelRatio,
    kpi: !!document.querySelector('.pg-main > .kpi'),
    band: !!document.querySelector('.pg-art-band'),
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth
  };
}"""

NAME = '君の知らない物語'
LONG = '开往春天的地铁'
NOART = '愛言葉'

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══ A 桌面：形状 / 分辨率 / 三栏对齐 ═══════════════════════════════
    pg = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    open_song(pg, NAME)
    d = pg.evaluate(GEO)

    R.ok(not d.get('missing'), '有封面的歌渲染出 .pg-album')
    R.ok(d['w'] == d['h'], '封套是正方形（%d×%d）' % (d['w'], d['h']))
    R.ok(d['w'] == 300, '桌面封套宽 300（实测 %d）' % d['w'])
    R.ok(d['natural'] == [SRC_MAX, SRC_MAX], '源图 %d×%d' % tuple(d['natural']))
    R.ok(d['w'] * d['dpr'] <= SRC_MAX,
         '显示宽 × DPR ≤ 源图宽（%d×%g = %d ≤ %d）' % (d['w'], d['dpr'], d['w'] * d['dpr'], SRC_MAX))
    R.ok(abs(d['top'] - d['statsTop']) <= 2,
         '封套与字段表顶部齐平（%d / %d）' % (d['top'], d['statsTop']))
    R.ok(abs(d['bottom'] - d['statsBottom']) <= 2,
         '封套与字段表底边齐平（%d / %d）' % (d['bottom'], d['statsBottom']))
    R.ok(d['rows'] == 4, '字段表四行（实测 %d）' % d['rows'])
    R.ok(d['alt'].strip() != '', '封面 img 有 alt（可访问性）', d['alt'][:24])
    R.ok(d['album'] == NAME, '展签写出了专辑名', d['album'])
    src_line = pg.evaluate("""() => {
      const e = document.querySelector('.alb-src');
      return e ? e.textContent.replace(/\\s+/g, ' ').trim() : '';
    }""")
    R.ok('Cover Art Archive' in src_line or 'Apple Music' in src_line,
         '展签标出藏品来源', src_line[:36])
    R.ok(not d['band'], '页头下方不再有旧的横条 .pg-art-band')
    R.ok(not d['kpi'], '有封面时不再重复铺横条指标')
    R.ok(d['scrollW'] == d['clientW'], '桌面无横向溢出（%d / %d）' % (d['scrollW'], d['clientW']))

    # 封面文件真的能取到（产物存在且不是空壳）
    src = pg.evaluate("() => document.querySelector('.alb-img').currentSrc")
    try:
        code = urllib.request.urlopen(src, timeout=10).getcode()
    except Exception as e:                                   # noqa: BLE001
        code = str(e)[:40]
    R.ok(code == 200, '封面图可访问（%s）' % src.split('/index.html')[-1][:60], str(code))

    # ══ B 灯箱：1:1 像素，不超采样 ════════════════════════════════════
    pg.click('#albZoom')
    pg.wait_for_timeout(700)
    z = pg.evaluate("""() => {
      const m = document.querySelector('.alb-modal');
      if (!m) return null;
      const i = m.querySelector('img');
      const r = i.getBoundingClientRect();
      const body = m.querySelector('.modal-body');
      return {w: Math.round(r.width), h: Math.round(r.height),
              natural: [i.naturalWidth, i.naturalHeight],
              bodyOverflow: body ? body.scrollHeight > body.clientHeight + 2 : null,
              title: (m.querySelector('.modal-head h3') || {}).textContent || '',
              kicker: (m.querySelector('.modal-kicker') || {}).textContent || ''};
    }""")
    R.ok(z is not None, '点封面能打开灯箱')
    if z:
        R.ok(z['w'] <= SRC_MAX and z['w'] == z['h'], '灯箱图保持正方形且不超源尺寸（%d×%d）' % (z['w'], z['h']))
        R.ok(z['w'] <= z['natural'][0], '灯箱不放大超过真像素（%d ≤ %d）' % (z['w'], z['natural'][0]))
        R.ok(z['bodyOverflow'] is False, '灯箱内容不需滚动（640 图 + 标题栏放得下）')
        R.ok(z['title'].strip() != '', '灯箱标题是专辑名', z['title'])
        R.ok('ALBUM' in z['kicker'].upper(), '灯箱 kicker 标了来源', z['kicker'])
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)
    R.ok(pg.evaluate("() => !document.querySelector('.alb-modal')"), 'ESC 能关闭灯箱')

    # ══ C 长专辑名不许撑破 ════════════════════════════════════════════
    open_song(pg, LONG)
    dl = pg.evaluate(GEO)
    R.ok(not dl.get('missing'), '长专辑名的歌也有封套')
    R.ok(dl['scrollW'] == dl['clientW'],
         '长专辑名不撑出横向滚动（%d / %d）' % (dl['scrollW'], dl['clientW']))
    R.ok(dl['album'].strip() != '', '长专辑名完整写出', dl['album'][:30])
    R.ok(abs(dl['bottom'] - dl['statsBottom']) <= 2,
         '长专辑名下封套仍与字段表齐底（%d / %d）' % (dl['bottom'], dl['statsBottom']))

    # ══ D 无封面：干净退回指标条 ═════════════════════════════════════
    open_song(pg, NOART, settle=900)
    dn = pg.evaluate(GEO)
    R.ok(dn.get('missing') is True, '没有封面时不渲染空壳 .pg-album')
    R.ok(dn['kpi'] is True, '没有封面时退回横条指标（.pg-main > .kpi）')
    R.ok(not dn['band'], '无封面也不出现旧横条')

    # ══ E 平板 / 手机：等比收窄、无溢出 ═══════════════════════════════
    for tag, vp, dsf, want_max in (('平板 820', {'width': 820, 'height': 1180}, 2, 640),
                                   ('手机 390', {'width': 390, 'height': 844}, 3, 640)):
        pp = b.new_context(viewport=vp, device_scale_factor=dsf).new_page()
        pe = []
        pp.on('console', lambda m: pe.append(m.text) if m.type == 'error' else None)
        open_song(pp, NAME)
        dm = pp.evaluate(GEO)
        R.ok(dm['w'] * dm['dpr'] <= SRC_MAX,
             '%s 封套不超采样（%d×%g = %d ≤ %d）' % (tag, dm['w'], dm['dpr'], dm['w'] * dm['dpr'], SRC_MAX))
        R.ok(dm['scrollW'] == dm['clientW'],
             '%s 无横向溢出（%d / %d）' % (tag, dm['scrollW'], dm['clientW']))
        R.ok(dm['w'] == dm['h'], '%s 封套仍是正方形（%d×%d）' % (tag, dm['w'], dm['h']))
        if tag.startswith('手机'):
            R.ok(dm['w'] <= 200, '手机封套 ≤ 200（实测 %d）' % dm['w'])
            R.ok(dm['statsTop'] > dm['bottom'], '手机改成上图下文（字段表在封套下方）')
        R.ok(pe == [], '%s 控制台零报错' % tag, str(pe[:2]))
        pp.close()

    R.ok(errs == [], '桌面控制台零报错', str(errs[:2]))
    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if R.summary() else 1)
