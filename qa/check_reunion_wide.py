# -*- coding: utf-8 -*-
"""03 重逢黑底满幅到视口右缘的验收。

守的东西：
  · 黑底（含伪元素补的那一段）右缘贴视口右缘，中间不留浅色带；
  · 文字/进度条仍在安全区内，不压章节轨；
  · 轨压在黑块上时反色，滚到下方浅色列表后恢复；
  · 窄屏轨隐藏时，黑底仍满幅，无横向溢出。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('03 重逢黑底满幅右缘')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

GEO = """() => {
  const el = document.querySelector('.reunion-best');
  const af = getComputedStyle(el, '::after');
  const b = el.getBoundingClientRect();
  const rail = document.querySelector('.ch-rail');
  const rb = rail ? rail.getBoundingClientRect() : null;
  const right = Math.max(b.right, b.right + parseFloat(af.width || 0));
  const txtRight = (() => {
    let best = -1e9;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walk.nextNode())) {
      if (!(n.textContent || '').trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const q = rg.getBoundingClientRect();
      if (q.width > 0) best = Math.max(best, q.right);
    }
    return Math.round(best);
  })();
  return {
    boxRight: Math.round(b.right),
    afterW: Math.round(parseFloat(af.width || 0)),
    fillRight: Math.round(right),
    vw: innerWidth,
    overflow: document.documentElement.scrollWidth - innerWidth,
    txtRight: txtRight,
    railLeft: rb ? Math.round(rb.left) : null,
    onPlate: rail ? rail.classList.contains('on-plate') : null,
    bestTop: Math.round(b.top), bestBottom: Math.round(b.bottom),
    railCy: rb ? Math.round((rb.top + rb.bottom) / 2) : null
  };
}"""

GOTO = """(where) => {
  const el = document.querySelector('#ch-03');
  const top = el.getBoundingClientRect().top + scrollY;
  const best = document.querySelector('.reunion-best').getBoundingClientRect();
  const y = where === 'best' ? (best.top + scrollY + best.height / 2 - innerHeight / 2)
          : where === 'list' ? (top + el.offsetHeight - innerHeight * 0.35)
          : top + 40;
  window.scrollTo({ top: y, behavior: 'instant' });
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    for vw in (2560, 1920, 1440, 1280, 1100):
        pg = b.new_context(viewport={'width': vw, 'height': 900}).new_page()
        sitelib.goto(pg, URL + '#/')
        pg.wait_for_timeout(900)
        pg.evaluate(GOTO, 'best')
        pg.wait_for_timeout(420)
        d = pg.evaluate(GEO)
        R.ok(d['fillRight'] >= d['vw'] - 1,
             '%d · 黑底右缘铺到视口（%d ≥ %d）' % (vw, d['fillRight'], d['vw']),
             'box=%d after=%d' % (d['boxRight'], d['afterW']))
        R.ok(d['txtRight'] <= d['railLeft'] - 8,
             '%d · 文字最右缘距轨 %dpx（≥8）' % (vw, d['railLeft'] - d['txtRight']))
        R.ok(d['overflow'] <= 0, '%d · 无横向溢出（%+d）' % (vw, d['overflow']))
        R.ok(d['onPlate'] is True,
             '%d · 轨压在黑底上 → 反色' % vw,
             'cy=%d best=[%d,%d]' % (d['railCy'], d['bestTop'], d['bestBottom']))
        pg.close()

    # 滚到下方浅色列表：轨要恢复常态色
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(900)
    pg.evaluate(GOTO, 'best')
    pg.wait_for_timeout(420)
    R.ok(pg.evaluate(GEO)['onPlate'] is True, '1440 · 黑块区反色（前）')
    pg.evaluate(GOTO, 'list')
    pg.wait_for_timeout(460)
    d = pg.evaluate(GEO)
    R.ok(d['onPlate'] is False,
         '1440 · 滚到浅色列表区恢复常态',
         'cy=%d best=[%d,%d]' % (d['railCy'], d['bestTop'], d['bestBottom']))
    pg.close()

    # ≤1024 轨隐藏：黑底照样满幅
    for vw in (1024, 820, 390):
        pg = b.new_context(viewport={'width': vw, 'height': 900}).new_page()
        sitelib.goto(pg, URL + '#/')
        pg.wait_for_timeout(900)
        pg.evaluate(GOTO, 'best')
        pg.wait_for_timeout(400)
        d = pg.evaluate(GEO)
        R.ok(d['fillRight'] >= d['vw'] - 1,
             '%d · 窄屏黑底满幅（%d ≥ %d）' % (vw, d['fillRight'], d['vw']))
        # 390 视口原本就有 1px 底噪（隐藏黑块后照样 +1），与本改动无关
        R.ok(d['overflow'] <= 1, '%d · 窄屏无横向溢出（%+d）' % (vw, d['overflow']))
        pg.close()

    b.close()

sys.exit(0 if R.summary() else 1)
