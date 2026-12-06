# -*- coding: utf-8 -*-
"""首页右侧章节轨（.ch-rail）与正文的重叠验收。

为什么单独一套：这块的失败方式很隐蔽 —— 元素盒子全宽是常态（section、背景层），
真正的问题只有「**文字**落进轨的矩形里」才看得见。所以主力断言用 Range 取每个
文字节点的实际矩形，和轨的矩形求交，而不是拿元素的 border-box 去比。

守的东西：
  · 每一章、多种视口下，轨左侧的正文文字一个都不许落进轨的矩形；
  · 轨自身是 position:fixed、不参与文档流、不撑出横向滚动；
  · 五张数字卡/黑场章节上轨要反色（深灰刻度压黑底 = 看不见）；
  · ≤1024 轨隐藏，版心把安全区还回去（不做无用留白）。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('首页章节轨不与正文重叠')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

RAIL = """() => {
  const r = document.querySelector('.ch-rail');
  if (!r) return null;
  const b = r.getBoundingClientRect();
  const cs = getComputedStyle(r);
  return {
    l: Math.round(b.left), t: Math.round(b.top),
    right: Math.round(b.right), b: Math.round(b.bottom),
    w: Math.round(b.width), h: Math.round(b.height),
    pos: cs.position, z: cs.zIndex, disp: cs.display,
    onPlate: r.classList.contains('on-plate'),
    items: [...r.querySelectorAll('.rail-item')].map(i => {
      const q = i.getBoundingClientRect();
      return { l: Math.round(q.left), r: Math.round(q.right),
               on: i.classList.contains('is-on') };
    })
  };
}"""

# 取「文字的真实矩形」（Range），只留与轨垂直相交的那些
CLASH = """() => {
  const r = document.querySelector('.ch-rail');
  const rb = r.getBoundingClientRect();
  const out = [];
  const walk = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const t = (n.textContent || '').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || el.closest('.ch-rail')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    const b = rg.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    if (b.bottom < rb.top - 2 || b.top > rb.bottom + 2) continue;   /* 垂直不相交免谈 */
    if (b.right <= rb.left + 1) continue;                            /* 已在轨左侧 */
    out.push({ r: Math.round(b.right), t: t.replace(/\\s+/g, ' ').slice(0, 18),
               cls: (el.className || '').toString().slice(0, 24) });
  }
  return { railLeft: Math.round(rb.left), hits: out };
}"""

RIGHTMOST = """() => {
  const r = document.querySelector('.ch-rail');
  const rb = r.getBoundingClientRect();
  let best = -1e9, who = '';
  const walk = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const t = (n.textContent || '').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || el.closest('.ch-rail')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    const b = rg.getBoundingClientRect();
    if (b.width < 1) continue;
    if (b.bottom < rb.top - 2 || b.top > rb.bottom + 2) continue;
    if (b.right > best) { best = b.right; who = t.slice(0, 14); }
  }
  return { right: Math.round(best), txt: who };
}"""

GOTO = """(sel) => {
  const el = document.querySelector(sel);
  if (!el) return false;
  window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + 40, behavior: 'instant' });
  return true;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ── A 多视口 × 每一章：文字不许落进轨 ──────────────────────────────
    for vw in (1920, 1600, 1440, 1280, 1100, 1025):
        pg = b.new_context(viewport={'width': vw, 'height': 900}).new_page()
        sitelib.goto(pg, URL + '#/')
        pg.wait_for_timeout(1000)
        rail = pg.evaluate(RAIL)
        if not rail or rail['disp'] == 'none':
            R.ok(False, '%d · 轨应可见（>1024）' % vw)
            pg.close()
            continue
        R.ok(rail['pos'] == 'fixed' and rail['z'] == '300',
             '%d · 轨是 fixed / z=300（%s / %s）' % (vw, rail['pos'], rail['z']))
        R.ok(rail['w'] <= 120, '%d · 轨宽 %dpx，不超 120' % (vw, rail['w']))

        for sel, name in (('#ch-01', '01 数字'), ('#ch-02', '02 场次'),
                          ('#ch-03', '03 重逢'), ('#ch-04', '04 金曲'),
                          ('#ch-05', '05 抽歌')):
            pg.evaluate(GOTO, sel)
            pg.wait_for_timeout(300)
            d = pg.evaluate(CLASH)
            R.ok(not d['hits'],
                 '%d · %s 正文不压轨' % (vw, name),
                 str(d['hits'][:3]))
            m = pg.evaluate(RIGHTMOST)
            gap = d['railLeft'] - m['right']
            R.ok(gap >= 8, '%d · %s 文字最右缘距轨 %dpx（≥8）' % (vw, name, gap),
                 '%r right=%d railLeft=%d' % (m['txt'], m['right'], d['railLeft']))
        # 不撑出横向滚动
        over = pg.evaluate('() => document.documentElement.scrollWidth - innerWidth')
        R.ok(over <= 0, '%d · 无横向溢出（%+d）' % (vw, over))
        pg.close()

    # ── B ≤1024：轨隐藏、安全区还回去 ───────────────────────────────
    for vw in (1024, 820, 390):
        pg = b.new_context(viewport={'width': vw, 'height': 900}).new_page()
        sitelib.goto(pg, URL + '#/')
        pg.wait_for_timeout(900)
        R.ok(pg.evaluate(RAIL) is None or pg.evaluate(RAIL)['disp'] == 'none',
             '%d · 轨已隐藏' % vw)
        pad = pg.evaluate("""() => {
          const cs = getComputedStyle(document.documentElement);
          return [cs.getPropertyValue('--pad-r').trim(), cs.getPropertyValue('--pad-x').trim()];
        }""")
        R.ok(pad[0] == pad[1], '%d · 安全区已收回（pad-r=%s pad-x=%s）'
             % (vw, pad[0], pad[1]))
        pg.close()

    # ── C 轨的配色跟着背景走 ─────────────────────────────────────────
    tone = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(tone, URL + '#/')
    tone.wait_for_timeout(1200)
    R.ok(tone.evaluate(RAIL)['onPlate'] is True, '00 舞台（黑场）· 轨反色')

    tg = tone.evaluate('() => window.__homeFigs.get().targets')
    # 五张卡：第 1/3/5 张是纸面，第 2/4 张是黑场（nth-child(even)）
    for i, plate in ((0, False), (1, True), (2, False), (3, True), (4, False)):
        tone.evaluate("(v) => window.scrollTo({ top: v, behavior: 'instant' })", tg[i])
        tone.wait_for_timeout(360)
        r = tone.evaluate(RAIL)
        R.ok(r['onPlate'] is plate,
             '01 · 第 %d 张卡（%s）轨配色正确' % (i + 1, '黑场' if plate else '纸面'),
             'on-plate=%s' % r['onPlate'])

    for sel, name, plate in (('#ch-02', '02 场次', False), ('#ch-03', '03 重逢', False),
                             ('#ch-04', '04 金曲', False), ('#ch-05', '05 抽歌', True)):
        tone.evaluate("""(s) => {
          const el = document.querySelector(s);
          window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + el.offsetHeight * 0.4,
                            behavior: 'instant' });
        }""", sel)
        tone.wait_for_timeout(360)
        r = tone.evaluate(RAIL)
        R.ok(r['onPlate'] is plate,
             '%s · 轨配色%s' % (name, '反色' if plate else '正常'),
             'on-plate=%s' % r['onPlate'])

    # 轨的编号顺序与选中态
    last = tone.evaluate(RAIL)
    R.ok([i['on'] for i in last['items']].count(True) == 1,
         '轨上同时只有一个选中项')

    b.close()

sys.exit(0 if R.summary() else 1)
