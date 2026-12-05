# -*- coding: utf-8 -*-
"""详情页视觉素材验收：右栏唱片展台（歌曲页）+ 本场立绘（演出日页）。

v5.2 起两页的右栏各有一件「实体」：
  · 歌曲页：封套 + 展签 + 四项字段，竖排在右栏顶部（原来横铺在页首）；
  · 演出日页：右栏最底一格放本场立绘，底边渐隐融进纸面。
风险点（每条都对应一个断言）：
  · 封套被拉伸/裁切 → 又会退回「横条里露一条」的老样子；
  · 显示宽超过源图（640）就是拿小图放大 —— 用户抱怨的正是这个；
  · 搬到右栏后若没落位，会跑到左列或页底；
  · 手机上若按 DOM 顺序排，封面必须仍在页首（不能掉到历史演出后面）；
  · 立绘若硬切/被裁，会出现「半截人」；若定位错，会压住点歌记录。
所以这里断几何数值与 DOM 事实，不看渲染图。
"""
import os
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('右栏视觉素材（展台 + 立绘）')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

SRC_MAX = 640        # 产物规格：docs/assets/covers 全是 640×640 WebP

# 一项把「展台」的三块纵向位置、栏位、尺寸一次测全
GEO = """() => {
  const a = document.querySelector('.side-album');
  const grid = document.querySelector('.song-detail-grid');
  const col = document.querySelector('.sd-col');
  if (!a) return {missing: true,
                  kpi: !!document.querySelector('.pg-main > .kpi'),
                  grid: !!grid,
                  scrollW: document.documentElement.scrollWidth,
                  clientW: document.documentElement.clientWidth};
  const cv = a.querySelector('.alb-cover');
  const img = a.querySelector('.alb-img');
  const st = a.querySelector('.alb-stats');
  const nm = a.querySelector('.alb-name');
  const flag = a.querySelector('.alb-flag');
  const by = a.querySelector('.alb-by');
  const note = a.querySelector('.alb-note');
  const cr = cv.getBoundingClientRect();
  const ar = a.getBoundingClientRect();
  const sr = st ? st.getBoundingClientRect() : null;
  const nr = nm ? nm.getBoundingClientRect() : null;
  const cw = col ? col.getBoundingClientRect() : null;
  return {
    w: Math.round(cr.width), h: Math.round(cr.height),
    top: Math.round(cr.top), bottom: Math.round(cr.bottom),
    boxTop: Math.round(ar.top), boxLeft: Math.round(ar.left), boxW: Math.round(ar.width),
    colRight: cw ? Math.round(cw.right) : null, colTop: cw ? Math.round(cw.top) : null,
    statsTop: sr ? Math.round(sr.top) : null,
    nameTop: nr ? Math.round(nr.top) : null,
    nameW: nr ? Math.round(nr.width) : null,
    flagTop: flag ? Math.round(flag.getBoundingClientRect().top) : null,
    byTop: by ? Math.round(by.getBoundingClientRect().top) : null,
    noteTop: note ? Math.round(note.getBoundingClientRect().top) : null,
    rows: st ? st.children.length : 0,
    natural: img ? [img.naturalWidth, img.naturalHeight] : null,
    alt: img ? (img.getAttribute('alt') || '') : '',
    album: nm ? nm.textContent.trim() : '',
    col2: getComputedStyle(a).gridColumnStart,
    dpr: window.devicePixelRatio,
    kpi: !!document.querySelector('.pg-main > .kpi'),
    oldBlock: !!document.querySelector('.pg-album'),
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth
  };
}"""

LIVE = """() => {
  const f = document.querySelector('.lv-art');
  if (!f) return {missing: true, scrollW: document.documentElement.scrollWidth,
                  clientW: document.documentElement.clientWidth};
  const im = f.querySelector('img');
  const cs = getComputedStyle(im);
  const r = f.getBoundingClientRect();
  const ir = im.getBoundingClientRect();
  const aside = f.closest('.detail-side').getBoundingClientRect();
  const reqs = f.previousElementSibling ? f.previousElementSibling.getBoundingClientRect() : null;
  return {
    box: [Math.round(r.width), Math.round(r.height)],
    img: [Math.round(ir.width), Math.round(ir.height)],
    natural: [im.naturalWidth, im.naturalHeight],
    src: im.getAttribute('src'),
    mask: cs.webkitMaskImage || cs.maskImage,
    fit: cs.objectFit,
    ratio: +(ir.width / ir.height).toFixed(2),
    asideBottom: Math.round(aside.bottom),
    figBottom: Math.round(r.bottom),
    prevBottom: reqs ? Math.round(reqs.bottom) : null,
    cap: (f.querySelector('figcaption') || {}).textContent || '',
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth
  };
}"""

NAME = '君の知らない物語'
LONG = '开往春天的地铁'
NOART = '愛言葉'
LIVE1 = '2025-10-28'
LIVE2 = '2026-12-02'


def open_song(pg, name, settle=1000):
    sitelib.goto(pg, URL + '#/song/' + urllib.parse.quote(name))
    pg.wait_for_timeout(settle)


def open_live(pg, date, settle=900):
    sitelib.goto(pg, URL + '#/live/' + date)
    pg.wait_for_timeout(settle)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══ A 桌面：右栏落位 / 形状 / 分辨率 / 展签顺序 ═════════════════════
    pg = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    open_song(pg, NAME)
    d = pg.evaluate(GEO)

    R.ok(not d.get('missing'), '有封面的歌渲染出 .side-album')
    R.ok(d.get('col2') == '2', '展台落在网格第 2 列（实测 %s）' % d.get('col2'))
    R.ok(d['boxLeft'] >= d['colRight'], '展台整体在左列右侧（%d ≥ %d）' % (d['boxLeft'], d['colRight']))
    R.ok(abs(d['boxTop'] - d['colTop']) <= 2, '展台与左列顶部齐平（%d / %d）' % (d['boxTop'], d['colTop']))
    R.ok(d['w'] == d['h'], '封套是正方形（%d×%d）' % (d['w'], d['h']))
    R.ok(d['w'] == 300, '桌面封套宽 300（实测 %d）' % d['w'])
    R.ok(d['natural'] == [SRC_MAX, SRC_MAX], '源图 %d×%d' % tuple(d['natural']))
    R.ok(d['w'] * d['dpr'] <= SRC_MAX,
         '显示宽 × DPR ≤ 源图宽（%d×%g = %d ≤ %d）' % (d['w'], d['dpr'], d['w'] * d['dpr'], SRC_MAX))
    R.ok(d['w'] <= d['boxW'], '封套不撑出右栏（%d ≤ %d）' % (d['w'], d['boxW']))
    # 纵向顺序：小标 → 封套 → 专辑名 → 原唱 → 注解 → 字段表
    R.ok(d['flagTop'] < d['top'], '「ALBUM COVER」小标在封套上方')
    R.ok(d['nameTop'] >= d['bottom'] - 2, '专辑名在封套下方（%d ≥ %d）' % (d['nameTop'], d['bottom']))
    R.ok(d['byTop'] >= d['nameTop'], '原唱在专辑名下方')
    R.ok(d['noteTop'] >= d['byTop'], '注解在原唱下方')
    R.ok(d['statsTop'] >= d['noteTop'], '字段表在注解下方')
    R.ok(d['rows'] == 4, '字段表四行（实测 %d）' % d['rows'])
    R.ok(d['alt'].strip() != '', '封面 img 有 alt（可访问性）', d['alt'][:24])
    R.ok(d['album'] == NAME, '展签写出了专辑名', d['album'])
    src_line = pg.evaluate("""() => {
      const e = document.querySelector('.alb-src');
      return e ? e.textContent.replace(/\\s+/g, ' ').trim() : '';
    }""")
    R.ok('Cover Art Archive' in src_line or 'Apple Music' in src_line,
         '展签标出藏品来源', src_line[:36])
    R.ok(not d['oldBlock'], '页首不再有旧的整版 .pg-album 块')
    R.ok(not d['kpi'], '有封面时页首不重复铺横条指标')
    R.ok(d['scrollW'] == d['clientW'], '桌面无横向溢出（%d / %d）' % (d['scrollW'], d['clientW']))

    src = pg.evaluate("() => document.querySelector('.alb-img').currentSrc")
    try:
        code = urllib.request.urlopen(src, timeout=10).getcode()
    except Exception as e:                                   # noqa: BLE001
        code = str(e)[:40]
    R.ok(code == 200, '封面图可访问（%s）' % src.split('/index.html')[-1][:60], str(code))

    # ══ B 灯箱：1:1 像素，不超采样（v5.1 行为不变） ════════════════════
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

    # ══ C 长专辑名：在 340 栏里折行而不是撑破 ══════════════════════════
    open_song(pg, LONG)
    dl = pg.evaluate(GEO)
    R.ok(not dl.get('missing'), '长专辑名的歌也有展台')
    R.ok(dl['scrollW'] == dl['clientW'],
         '长专辑名不撑出横向滚动（%d / %d）' % (dl['scrollW'], dl['clientW']))
    R.ok(dl['nameW'] <= dl['boxW'] + 1, '专辑名不撑出栏宽（%d ≤ %d）' % (dl['nameW'], dl['boxW']))
    R.ok(dl['album'].strip() != '', '长专辑名完整写出', dl['album'][:30])

    # ══ D 无封面：右栏不出现空壳，页首退回横条指标 ═════════════════════
    open_song(pg, NOART, settle=900)
    dn = pg.evaluate(GEO)
    R.ok(dn.get('missing') is True, '没有封面时不渲染空壳 .side-album')
    R.ok(dn['kpi'] is True, '没有封面时退回横条指标（.pg-main > .kpi）')
    R.ok(dn['scrollW'] == dn['clientW'], '无封面也无横向溢出')
    dom_order = pg.evaluate("""() => {
      const g = document.querySelector('.song-detail-grid');
      return g ? Array.from(g.children).map(e => e.className.split(' ')[0]) : [];
    }""")
    R.ok(dom_order == ['sd-col', 'detail-side'],
         '无封面时网格只有左列 + 侧栏', ' / '.join(dom_order))

    # ══ E 平板 / 手机：不超采样、无溢出、手机封面仍在页首 ══════════════
    for tag, vp, dsf in (('平板 820', {'width': 820, 'height': 1180}, 2),
                         ('手机 390', {'width': 390, 'height': 844}, 3)):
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
        off = pp.evaluate("""() => {
          const a = document.querySelector('.side-album').getBoundingClientRect();
          const c = document.querySelector('.sd-col').getBoundingClientRect();
          return {aTop: Math.round(a.top + scrollY), cTop: Math.round(c.top + scrollY)};
        }""")
        R.ok(off['aTop'] < off['cTop'], '%s 封套在时间轴之前（%d < %d）' % (tag, off['aTop'], off['cTop']))
        if tag.startswith('手机'):
            R.ok(dm['w'] <= 200, '手机封套 ≤ 200（实测 %d）' % dm['w'])
            R.ok(dm['statsTop'] > dm['bottom'], '手机字段表在封套下方')
        R.ok(pe == [], '%s 控制台零报错' % tag, str(pe[:2]))
        pp.close()

    # ══ F 演出日：右栏最底一格立绘 ═════════════════════════════════════
    open_live(pg, LIVE1)
    lv = pg.evaluate(LIVE)
    R.ok(not lv.get('missing'), '演出日渲染出 .lv-art 立绘')
    if not lv.get('missing'):
        R.ok(lv['natural'][0] > 0 and lv['natural'][1] > 0,
             '立绘真的加载出来了（%d×%d）' % tuple(lv['natural']))
        R.ok(abs(lv['ratio'] - 0.75) <= 0.03, '立绘是 3:4 竖幅（实测 %.2f）' % lv['ratio'])
        R.ok(lv['fit'] == 'cover', '立绘用 cover 裁切（不拉伸变形）', lv['fit'])
        R.ok('gradient' in (lv['mask'] or ''), '立绘底边有渐隐遮罩（不硬切）', (lv['mask'] or '')[:40])
        R.ok(lv['prevBottom'] is None or lv['figBottom'] > lv['prevBottom'],
             '立绘在点歌记录之后（不重叠）')
        R.ok(abs(lv['figBottom'] - lv['asideBottom']) <= 2,
             '立绘贴住右栏底边（%d / %d）' % (lv['figBottom'], lv['asideBottom']))
        R.ok('本场' in lv['cap'], '立绘有展签说明', lv['cap'].replace('\n', ' ')[:24])
        R.ok(lv['scrollW'] == lv['clientW'],
             '桌面演出日无横向溢出（%d / %d）' % (lv['scrollW'], lv['clientW']))

        # 同一日期刷新后必须是同一张（「本场」不能是随机贴图）
        open_live(pg, LIVE1)
        lv2 = pg.evaluate(LIVE)
        R.ok(lv2['src'] == lv['src'], '同一日期刷新仍是同一张立绘', lv['src'])
        # 不同日期应当换人（确定性取模，不是固定一张）
        open_live(pg, LIVE2)
        lv3 = pg.evaluate(LIVE)
        R.ok(lv3.get('src') and lv3['src'] != lv['src'],
             '不同演出日换一张立绘（%s / %s）' % (lv['src'].split('/')[-1], lv3['src'].split('/')[-1]))

    for tag, vp, dsf in (('平板 820', {'width': 820, 'height': 1180}, 2),
                         ('手机 390', {'width': 390, 'height': 844}, 3)):
        pp = b.new_context(viewport=vp, device_scale_factor=dsf).new_page()
        pe = []
        pp.on('console', lambda m: pe.append(m.text) if m.type == 'error' else None)
        open_live(pp, LIVE1)
        lm = pp.evaluate(LIVE)
        R.ok(lm.get('src') == lv.get('src'), '%s 立绘与桌面同源（日期确定）' % tag)
        R.ok(lm['box'][0] <= 401, '%s 立绘不横行铺满（宽 %d ≤ 400）' % (tag, lm['box'][0]))
        R.ok(lm['scrollW'] == lm['clientW'],
             '%s 演出日无横向溢出（%d / %d）' % (tag, lm['scrollW'], lm['clientW']))
        R.ok(pe == [], '%s 演出日控制台零报错' % tag, str(pe[:2]))
        pp.close()

    R.ok(errs == [], '桌面控制台零报错', str(errs[:2]))
    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if R.summary() else 1)
