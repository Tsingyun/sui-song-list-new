# -*- coding: utf-8 -*-
"""详情页视觉素材验收：页头封套（歌曲页）+ 本场立绘（演出日页）。

v5.3 起两页各有一件「实体」，但位置换了：
  · 歌曲页：封面搬进**页头右上角**，右栏整列让给「演唱信息」四项字段；
  · 演出日页：右栏最底一格放本场立绘，底边渐隐融进纸面。

风险点（每条都对应一个断言）：
  · 封套被拉伸/裁切 → 又会退回「横条里露一条」的老样子；
  · 显示宽超过源图（640）就是拿小图放大 —— 用户抱怨的正是这个；
  · 页头封套若用绝对定位，长歌名换行时会压到标题或动作键上；
  · 封套若没落进 .pg-head-in 的网格，会掉出页头、跑到正文里；
  · 右栏封套搬走后必须留下「演唱信息」，不能变成一整列空白；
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

R = sitelib.Report('页头封套 + 右栏演唱信息 + 演出日立绘')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

SRC_MAX = 640        # 产物规格：docs/assets/covers 全是 640×640 WebP

# 一次把「页头封套」与「右栏演唱信息」的几何量全测了
GEO = """() => {
  const q = s => document.querySelector(s);
  const head = q('.pg-head-in');
  const fig = q('.pgh-cover');
  const hit = fig ? fig.querySelector('.alb-hit') : null;
  const img = fig ? fig.querySelector('.alb-img') : null;
  const cap = fig ? fig.querySelector('.pgh-cover-cap') : null;
  const ttl = q('.pgh-title');
  const topLine = q('.pgh-top');
  const bottom = q('.pgh-bottom');
  const rec = q('.side-record');
  const col = q('.sd-col');
  const grid = q('.song-detail-grid');
  const R2 = e => e ? e.getBoundingClientRect() : null;
  const r = R2(hit), fr = R2(fig), tr = R2(ttl), pr = R2(topLine), br = R2(bottom), hr = R2(head);
  const rr = R2(rec), cr = R2(col);
  const st = rec ? rec.querySelector('.alb-stats') : null;
  const note = q('.alb-note');
  return {
    hasCover: head ? head.classList.contains('has-cover') : false,
    cover: r ? {w: Math.round(r.width), h: Math.round(r.height),
                top: Math.round(r.top), bottom: Math.round(r.bottom),
                left: Math.round(r.left), right: Math.round(r.right)} : null,
    figTop: fr ? Math.round(fr.top) : null,
    figBottom: fr ? Math.round(fr.bottom) : null,
    figLeft: fr ? Math.round(fr.left) : null,
    capText: cap ? cap.textContent.replace(/\\s+/g, ' ').trim() : '',
    titleRight: tr ? Math.round(tr.right) : null,
    titleTop: tr ? Math.round(tr.top) : null,
    titleBottom: tr ? Math.round(tr.bottom) : null,
    topBottom: pr ? Math.round(pr.bottom) : null,
    actTop: br ? Math.round(br.top) : null,
    headTop: hr ? Math.round(hr.top) : null,
    headBottom: hr ? Math.round(hr.bottom) : null,
    headLeft: hr ? Math.round(hr.left) : null,
    headRight: hr ? Math.round(hr.right) : null,
    contentRight: br ? Math.round(br.right) : null,
    recImg: rec ? rec.querySelectorAll('img').length : -1,
    recTop: rr ? Math.round(rr.top) : null,
    recLeft: rr ? Math.round(rr.left) : null,
    recRows: st ? st.children.length : 0,
    recText: rec ? rec.querySelector('.side-h').textContent.trim() : '',
    colRight: cr ? Math.round(cr.right) : null,
    colTop: cr ? Math.round(cr.top) : null,
    gridCol2: rec ? getComputedStyle(rec).gridColumnStart : '',
    natural: img ? [img.naturalWidth, img.naturalHeight] : null,
    alt: img ? (img.getAttribute('alt') || '') : '',
    noteInDom: !!note,
    noteText: document.body.textContent.indexOf('不是同一个录音') !== -1,
    sideAlbum: !!q('.side-album'),
    oldBlock: !!q('.pg-album'),
    dpr: window.devicePixelRatio,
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
ALBUM = '白色风车'          # 专辑名（依然范特西）与歌名不同，用来验图注
LONG = '开往春天的地铁'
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

    # ══ A 桌面：封套在页头右上，几何关系全对 ════════════════════════════
    pg = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    open_song(pg, NAME)
    d = pg.evaluate(GEO)

    R.ok(d['hasCover'], '.pg-head-in 挂了 .has-cover（页头切成两列）')
    R.ok(d['cover'] is not None, '有封面的歌在页头渲染出 .pgh-cover')
    if d['cover']:
        R.ok(d['cover']['w'] == d['cover']['h'], '封套是正方形（%d×%d）' % (d['cover']['w'], d['cover']['h']))
        R.ok(d['cover']['w'] == 270, '桌面封套宽 270（实测 %d）' % d['cover']['w'])
        R.ok(d['natural'] == [SRC_MAX, SRC_MAX], '源图 %d×%d' % tuple(d['natural']))
        R.ok(d['cover']['w'] * d['dpr'] <= SRC_MAX,
             '显示宽 × DPR ≤ 源图宽（%d×%g = %d ≤ %d）' %
             (d['cover']['w'], d['dpr'], d['cover']['w'] * d['dpr'], SRC_MAX))
        # 落位：右上角，右贴版心、左不压标题、上在档案号之下、下在动作行之上的页头内部
        R.ok(d['cover']['top'] >= d['topBottom'],
             '封套在档案号一行之下（%d ≥ %d）' % (d['cover']['top'], d['topBottom']))
        R.ok(d['cover']['bottom'] <= d['actTop'],
             '封套在动作行之上（%d ≤ %d）' % (d['cover']['bottom'], d['actTop']))
        R.ok(d['titleRight'] <= d['cover']['left'],
             '封套不压巨型标题（标题右 %d ≤ 封套左 %d）' % (d['titleRight'], d['cover']['left']))
        R.ok(abs(d['cover']['right'] - d['contentRight']) <= 2,
             '封套贴版心右缘（%d / %d）' % (d['cover']['right'], d['contentRight']))
        R.ok(d['cover']['top'] >= d['headTop'] and d['cover']['bottom'] <= d['headBottom'],
             '封套完全在页头黑场之内')
        R.ok(d['cover']['w'] <= (d['headRight'] - d['headLeft']) * 0.4,
             '封套没占掉半个页头（%d）' % d['cover']['w'])

    R.ok('ALBUM COVER' in d['capText'].upper(), '图注标了 ALBUM COVER', d['capText'][:40])
    R.ok('Cover Art Archive' in d['capText'] or 'Apple Music' in d['capText'],
         '图注标出藏品来源', d['capText'][:60])
    R.ok(d['alt'].strip() != '', '封面 img 有 alt（可访问性）', d['alt'][:24])

    # 用户要求删掉的那句注解，不能以任何形式回到页面里
    R.ok(not d['noteInDom'], '页面里没有 .alb-note 注解块')
    R.ok(not d['noteText'], '「不是同一个录音」那句已彻底删除')

    # 右栏：封套搬走后留的是「演唱信息」
    R.ok(not d['sideAlbum'], '右栏不再有旧的 .side-album 展台')
    R.ok(not d['oldBlock'], '页首不再有旧的整版 .pg-album 块')
    R.ok(d['recText'] == '演唱信息', '右栏首块标题是「演唱信息」', d['recText'])
    R.ok(d['recRows'] == 4, '演唱信息四行（实测 %d）' % d['recRows'])
    R.ok(d['recImg'] == 0, '右栏这一块不含任何图片（封面只在页头）')
    R.ok(d['gridCol2'] == '2', '演唱信息落在网格第 2 列（实测 %s）' % d['gridCol2'])
    R.ok(d['recLeft'] >= d['colRight'],
         '演唱信息整体在左列右侧（%d ≥ %d）' % (d['recLeft'], d['colRight']))
    R.ok(abs(d['recTop'] - d['colTop']) <= 2,
         '演唱信息与左列顶部齐平（%d / %d）' % (d['recTop'], d['colTop']))
    R.ok(d['scrollW'] == d['clientW'], '桌面无横向溢出（%d / %d）' % (d['scrollW'], d['clientW']))

    src = pg.evaluate("() => document.querySelector('.alb-img').currentSrc")
    try:
        code = urllib.request.urlopen(src, timeout=10).getcode()
    except Exception as e:                                   # noqa: BLE001
        code = str(e)[:40]
    R.ok(code == 200, '封面图可访问（%s）' % src.split('/index.html')[-1][:60], str(code))

    # ══ B 灯箱：1:1 像素，不超采样（行为不变） ══════════════════════════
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
    R.ok(z is not None, '点页头封面能打开灯箱')
    if z:
        R.ok(z['w'] <= SRC_MAX and z['w'] == z['h'], '灯箱图保持正方形且不超源尺寸（%d×%d）' % (z['w'], z['h']))
        R.ok(z['w'] <= z['natural'][0], '灯箱不放大超过真像素（%d ≤ %d）' % (z['w'], z['natural'][0]))
        R.ok(z['bodyOverflow'] is False, '灯箱内容不需滚动（640 图 + 标题栏放得下）')
        R.ok(z['title'].strip() != '', '灯箱标题是专辑名', z['title'])
        R.ok('ALBUM' in z['kicker'].upper(), '灯箱 kicker 标了来源', z['kicker'])
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)
    R.ok(pg.evaluate("() => !document.querySelector('.alb-modal')"), 'ESC 能关闭灯箱')

    # ══ C 图注写出专辑名（歌名 ≠ 专辑名的那首） ═════════════════════════
    open_song(pg, ALBUM)
    da = pg.evaluate(GEO)
    R.ok(da['cover'] is not None, '另一首有封面的歌也在页头出图')
    R.ok('依然范特西' in da['capText'], '图注写出专辑名（不是重复歌名）', da['capText'][:50])
    R.ok('白色风车' not in da['capText'].split('ALBUM COVER')[-1].replace('依然范特西', ''),
         '图注不把歌名当作专辑名重复一遍', da['capText'][:50])
    R.ok(da['scrollW'] == da['clientW'],
         '长歌名 + 封套不撑出横向滚动（%d / %d）' % (da['scrollW'], da['clientW']))

    # ══ D 长歌名：封套与标题互不挤压 ════════════════════════════════════
    open_song(pg, LONG)
    dl = pg.evaluate(GEO)
    R.ok(dl['cover'] is not None, '长歌名的歌也有页头封套')
    if dl['cover']:
        R.ok(dl['scrollW'] == dl['clientW'],
             '长歌名不撑出横向滚动（%d / %d）' % (dl['scrollW'], dl['clientW']))
        R.ok(dl['titleRight'] <= dl['cover']['left'],
             '长歌名的标题不钻到封套底下（%d ≤ %d）' % (dl['titleRight'], dl['cover']['left']))

    # ══ E 无封面：页头不出空壳，右栏仍是演唱信息 ════════════════════════
    noart = pg.evaluate("""() => {
      const list = (window.SUI.songs && window.SUI.songs.songs) || [];
      const s = list.find(x => !x.art);
      return s ? s.name : null;
    }""")
    R.ok(bool(noart), '数据里存在没有封面的歌（用来验空态）', str(noart))
    if noart:
        open_song(pg, noart, settle=900)
        dn = pg.evaluate(GEO)
        R.ok(not dn['hasCover'], '没封面时页头不挂 .has-cover（仍是单列）')
        R.ok(dn['cover'] is None, '没封面时不渲染 .pgh-cover 空壳')
        R.ok(dn['recRows'] == 4, '没封面时右栏照样有四项演唱信息')
        R.ok(dn['scrollW'] == dn['clientW'], '无封面也无横向溢出')
        dom_order = pg.evaluate("""() => {
          const g = document.querySelector('.song-detail-grid');
          return g ? Array.from(g.children).map(e => e.className.split(' ')[0]) : [];
        }""")
        R.ok(dom_order == ['side-record', 'sd-col', 'detail-side'],
             '网格结构与有封面时一致（演唱信息 / 左列 / 侧栏）', ' / '.join(dom_order))

    # ══ F 平板 / 手机：不超采样、无溢出、封面在标题与动作行之间 ══════════
    for tag, vp, dsf, cap in (('平板 820', {'width': 820, 'height': 1180}, 2, 220),
                              ('手机 390', {'width': 390, 'height': 844}, 3, 176)):
        pp = b.new_context(viewport=vp, device_scale_factor=dsf).new_page()
        pe = []
        pp.on('console', lambda m: pe.append(m.text) if m.type == 'error' else None)
        open_song(pp, NAME)
        dm = pp.evaluate(GEO)
        R.ok(dm['cover'] is not None, '%s 页头仍有封套' % tag)
        if dm['cover']:
            R.ok(dm['cover']['w'] * dm['dpr'] <= SRC_MAX,
                 '%s 封套不超采样（%d×%g = %d ≤ %d）' %
                 (tag, dm['cover']['w'], dm['dpr'], dm['cover']['w'] * dm['dpr'], SRC_MAX))
            R.ok(dm['cover']['w'] <= cap, '%s 封套宽度收到 %d 以内（实测 %d）' % (tag, cap, dm['cover']['w']))
            R.ok(dm['cover']['w'] == dm['cover']['h'], '%s 封套仍是正方形（%d×%d）' %
                 (tag, dm['cover']['w'], dm['cover']['h']))
            R.ok(dm['cover']['top'] >= dm['titleBottom'],
                 '%s 封套在标题下方（%d ≥ %d）' % (tag, dm['cover']['top'], dm['titleBottom']))
            R.ok(dm['cover']['bottom'] <= dm['actTop'],
                 '%s 封套在动作行之上（%d ≤ %d）' % (tag, dm['cover']['bottom'], dm['actTop']))
            R.ok(dm['cover']['left'] <= dm['headRight'] - 8,
                 '%s 封套没有贴出右边缘' % tag)
        R.ok(dm['scrollW'] == dm['clientW'],
             '%s 无横向溢出（%d / %d）' % (tag, dm['scrollW'], dm['clientW']))
        R.ok(dm['recRows'] == 4, '%s 右栏演唱信息仍是四行' % tag)
        R.ok(pe == [], '%s 控制台零报错' % tag, str(pe[:2]))
        pp.close()

    # ══ G 演出日：右栏最底一格立绘（行为未变） ═════════════════════════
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
