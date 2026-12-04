# -*- coding: utf-8 -*-
"""S8 收尾复核：全站可访问性 / 性能 / 三视口响应式。

  A. 可访问性：每个路由的 h1 唯一、图片有 alt、按钮与链接都有可访问名、跳转链接
  B. 性能：DOM 规模、滚动 3 秒的 rAF 帧数、反复换页后节点与样式表不堆积
  C. 响应式：390 / 820 / 1600 三个视口下所有路由都没有横向溢出
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('S8 收尾复核（全站可访问性 / 性能 / 响应式）')

ROUTES = ['#/', '#/songs', '#/frequent', '#/languages', '#/artists',
          '#/insights', '#/requests', '#/about', '#/me', '#/review']

A11Y_JS = """(() => {
  const bad = [];
  document.querySelectorAll('img').forEach(i => {
    if (i.getAttribute('alt') === null) bad.push('img 无 alt: ' + (i.src || '').slice(-40));
  });
  /* 可访问名：文字内容 / aria-label / aria-labelledby / title 任一即可 */
  const named = el => {
    const t = (el.textContent || '').trim();
    if (t) return true;
    if (el.getAttribute('aria-label')) return true;
    if (el.getAttribute('aria-labelledby')) return true;
    if (el.getAttribute('title')) return true;
    if (el.querySelector('img[alt]:not([alt=""])')) return true;
    return false;
  };
  /* [hidden] / display:none 的元素不在可访问树里，不参与这项检查
     （点歌页的「展开全部」在榜单不足一屏时是隐藏且无文字的） */
  const hidden = el => el.hidden || el.closest('[hidden]') ||
    getComputedStyle(el).display === 'none';
  document.querySelectorAll('button').forEach(b => {
    if (hidden(b)) return;
    if (!named(b)) bad.push('button 无可访问名: ' + (b.className || b.id || b.outerHTML.slice(0, 50)));
  });
  document.querySelectorAll('a[href]').forEach(a => {
    if (hidden(a)) return;
    if (!named(a)) bad.push('link 无可访问名: ' + (a.getAttribute('href') || '').slice(0, 40));
  });
  document.querySelectorAll('input, select, textarea').forEach(el => {
    const lab = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
    const wrap = el.closest('label');
    if (!lab && !wrap) bad.push('表单控件无标签: #' + (el.id || el.name || el.type));
  });
  return bad;
})()"""

H1_JS = "Array.from(document.querySelectorAll('#view h1')).map(h => h.textContent.trim().slice(0, 24))"

# 滚动 3 秒，同时数 rAF 帧数（headless 是 60Hz，满帧约 180）
FPS_JS = """new Promise(res => {
  let n = 0; const t0 = performance.now();
  const max = document.documentElement.scrollHeight - window.innerHeight;
  function f() {
    n++;
    const k = (performance.now() - t0) / 3000;
    window.scrollTo(0, Math.min(max, max * k));
    if (k < 1) requestAnimationFrame(f); else res(n);
  }
  requestAnimationFrame(f);
})"""


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    # ══════════════════════ A. 可访问性 ══════════════════════
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(900)
    R.ok(js(pg, "!!document.querySelector('.skip-link')"), '有「跳到主要内容」链接')
    R.ok(js(pg, "document.querySelector('.skip-link').getAttribute('href')") == '#view',
         '跳转链接指向 #view')
    for r in ROUTES:
        sitelib.goto(pg, URL + r)
        pg.wait_for_timeout(1100)
        bad = js(pg, A11Y_JS)
        R.ok(not bad, '%s 无可访问性缺口（%d）' % (r, len(bad)))
        if bad:
            for x in bad[:4]:
                print('      ' + x)
        h1 = js(pg, H1_JS)
        R.ok(len(h1) == 1, '%s 恰有一个 h1（%s）' % (r, h1[0] if h1 else '无'))

    # 焦点可见：Tab 能走到导航，且有可见描边
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(900)
    pg.keyboard.press('Tab')
    pg.keyboard.press('Tab')
    pg.wait_for_timeout(200)
    R.ok(js(pg, """(() => { const a = document.activeElement;
                          if (!a || a === document.body) return false;
                          const s = getComputedStyle(a);
                          return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; })()"""),
         'Tab 聚焦的元素有可见焦点样式')

    # ══════════════════════ B. 性能 ══════════════════════
    for r in ['#/songs', '#/insights', '#/requests', '#/me']:
        sitelib.goto(pg, URL + r)
        pg.wait_for_timeout(1300)
        nodes = js(pg, "document.getElementsByTagName('*').length")
        R.ok(nodes < 6000, '%s DOM 节点数 %d（< 6000）' % (r, nodes))
        frames = pg.evaluate(FPS_JS)
        # headless 是 60Hz；软件渲染下掉到 30 以下才算「明显卡顿」
        R.ok(frames >= 120, '%s 滚动 3 秒 %d 帧（≥ 120，约 %d fps）' % (r, frames, round(frames / 3)))

    # 反复换页不堆积
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(900)
    base = js(pg, "document.getElementsByTagName('*').length")
    sheets = js(pg, "document.styleSheets.length")
    for _ in range(6):
        for r in ROUTES:
            pg.evaluate("location.hash = %r" % r)
            pg.wait_for_timeout(160)
    pg.evaluate("location.hash = '#/songs'")
    pg.wait_for_timeout(1400)
    after = js(pg, "document.getElementsByTagName('*').length")
    R.ok(after <= base + 120, '反复换 60 次页后 DOM 不堆积（%d → %d）' % (base, after))
    R.ok(js(pg, "document.styleSheets.length") == sheets, '样式表数量没变')
    R.ok(js(pg, "document.querySelectorAll('#palRoot, .overlay').length") == 0,
         '没有残留的面板 / 弹层节点')
    R.ok(js(pg, "document.querySelectorAll('canvas').length <= 2"), '没有泄漏的 canvas 上下文')

    # 没有同步 layout thrash 的样式：动效只走 transform / opacity
    anim = js(pg, """(() => { const bad = [];
        for (const sheet of document.styleSheets) {
          let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
          for (const r of rules) {
            if (r.type !== CSSRule.KEYFRAMES_RULE) continue;
            for (const k of r.cssRules) {
              const t = k.style.cssText || '';
              ['width:', 'height:', 'top:', 'left:', 'margin', 'padding'].forEach(p => {
                if (t.indexOf(p) !== -1 && t.indexOf('translate') === -1) {
                  bad.push(r.name + ' → ' + t.slice(0, 60));
                }
              });
            }
          }
        }
        return bad; })()""")
    R.ok(len(anim) == 0, '关键帧动画不碰布局属性（命中 %d）' % len(anim))
    if anim:
        for x in anim[:5]:
            print('      ' + x)

    R.ok(not errs, '全程无控制台报错（%d 条）' % len(errs))
    if errs:
        for e in errs[:6]:
            print('      ' + e)
    ctx.close()

    # ══════════════════════ C. 三视口响应式 ══════════════════════
    for w, h, tag in [(390, 844, '手机'), (820, 1180, '平板'), (1600, 1000, '桌面')]:
        c2 = b.new_context(viewport={'width': w, 'height': h})
        p2 = c2.new_page()
        over = []
        for r in ROUTES:
            sitelib.goto(p2, URL + r)
            p2.wait_for_timeout(900)
            d = js(p2, "document.documentElement.scrollWidth - window.innerWidth")
            if d > 1:
                over.append('%s 溢出 %dpx' % (r, d))
        R.ok(not over, '%s %dpx：全部路由无横向溢出（%s）' % (tag, w, '；'.join(over) if over else 'OK'))
        c2.close()
    b.close()

R.summary()
sys.exit(0 if all(r[0] for r in R.rows) else 1)
