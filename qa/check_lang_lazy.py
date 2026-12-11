# -*- coding: utf-8 -*-
"""语言分类页 · 分批加载验收。

为什么单独一套：这一页以前是「四张表一次性把 1172 行全建出来」——打开就卡，
滚到下面还要等。改成懒加载之后，真正的风险不是「长得不一样」，而是：
  · 又退回一次性全建（首屏白等）；
  · 续载时把已有行清空重建（屏幕上闪一下、滚动位置被顶偏）；
  · 一个滚动手势被浏览器的滚动锚定补偿放大成「一口气载完」（背后被抽走）；
  · 排序 / 换语种之后状态没收干净（重复行、行数越排越多、错误态挂着不走）。
所以断言分五组：结构性预算 → 续载与去重 → 状态机 → 排序/跳转 → 视口与容错。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('语言分类页 · 分批加载')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

SHAPE = """() => {
  const rows = i => document.querySelectorAll('#langTable-' + i + ' tbody tr').length;
  const ft = i => { const f = document.getElementById('langFoot-' + i);
    return f ? { state: f.dataset.state, text: f.textContent.trim().replace(/\\s+/g, ' '),
                 btn: !!f.querySelector('[data-tb]') } : null; };
  return {
    rows: [0, 1, 2, 3].map(rows),
    all: document.querySelectorAll('table.tbl tbody tr').length,
    foot: [0, 1, 2, 3].map(ft),
    y: Math.round(scrollY),
    h: Math.round(document.body.scrollHeight),
    uniq0: new Set(Array.from(document.querySelectorAll('#langTable-0 tbody tr'))
      .map(r => r.dataset.song)).size,
    caps: document.querySelectorAll('#view table.tbl caption').length,
    heads: document.querySelectorAll('#view table.tbl thead').length,
  };
}"""


def rows0(pg):
    return pg.evaluate("() => document.querySelectorAll('#langTable-0 tbody tr').length")


def foot0(pg):
    return pg.evaluate("""() => ({ state: document.getElementById('langFoot-0').dataset.state,
                                  text: document.getElementById('langFoot-0').textContent.trim() })""")


def settle_scroll(pg):
    """等滚动真的停下：html 上是 scroll-behavior:smooth，程序滚动是异步的，
    不等停就去量位置，量到的是动画中间态（上一版 QA 就栽在这）。"""
    pg.evaluate("""() => new Promise(res => {
      let last = -1, same = 0;
      (function tick() {
        const y = Math.round(scrollY);
        if (y === last) { if (++same >= 5) return res(y); } else { same = 0; last = y; }
        requestAnimationFrame(tick);
      })();
    })""")


def scroll_to(pg, expr):
    """瞬时滚到某个位置（绕开 CSS 的 smooth），再等停。"""
    pg.evaluate("""(expr) => {
      const de = document.documentElement, prev = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto';
      window.scrollTo(0, eval(expr));
      de.style.scrollBehavior = prev;
    }""", expr)
    settle_scroll(pg)


def click_more(pg, idx=0):
    return pg.evaluate("""(i) => { const b = document.querySelector('#langFoot-' + i + ' [data-tb]');
                                   if (!b) return false; b.click(); return true; }""", idx)


with sync_playwright() as p:
    browser = p.chromium.launch(args=sitelib.GL_ARGS)
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.on('console', lambda m: None)

    # ══════════ A. 首屏只建一批（不是 1172 行）══════════
    sitelib.goto(page, URL + '#/languages')
    page.wait_for_timeout(600)
    a = page.evaluate(SHAPE)
    R.ok(a['rows'][0] <= 48, '首次进入只建第一批（≤48 行）', '第一张表 %d 行' % a['rows'][0])
    R.ok(a['all'] == a['rows'][0], '其余三张表此时一行未建', '全页 %d 行' % a['all'])
    R.ok(a['h'] < 9000, '首屏页面高度未被 1172 行撑开', '高 %dpx' % a['h'])
    R.ok(a['caps'] == 4 and a['heads'] == 4, '四张表的标题与表头先到位（表壳先出）',
         'caption %d / thead %d' % (a['caps'], a['heads']))
    R.ok(a['foot'][0]['state'] == 'more' and a['foot'][1]['state'] == 'idle',
         '脚注状态：已载入的表 = more，未载入 = idle',
         '%s / %s' % (a['foot'][0]['state'], a['foot'][1]['state']))
    # 总量不再写死：曲库每加一首歌这条就会过期（旧值 701，现值 703）。
    # 改为「已显示 48 / <真实总数>」，总量从页面 payload 现取。
    real_total = page.evaluate("() => (window.SUI.songs.langs || [])[0].count")
    R.ok(('已显示 48 / %d' % real_total) in a['foot'][0]['text'],
         '脚注写明「已显示 N / 总数」',
         '%s（期望 48 / %d）' % (a['foot'][0]['text'], real_total))

    # ══════════ B. 续载一批：+60 行、旧行一个不换 ══════════
    page.evaluate("() => { window.__lb = Array.from(document.querySelectorAll('#langTable-0 tbody tr')); }")
    n1 = rows0(page)
    click_more(page)
    page.wait_for_timeout(700)
    after = page.evaluate("""() => {
      const now = Array.from(document.querySelectorAll('#langTable-0 tbody tr'));
      const prev = window.__lb;
      let hit = 0;
      for (const tr of now) if (prev.indexOf(tr) !== -1) hit++;
      return { n: now.length, hit, prev: prev.length };
    }""")
    R.ok(after['n'] == n1 + 60, '点一次「继续载入」恰好补一批（+60 行）',
         '%d → %d' % (n1, after['n']))
    R.ok(after['hit'] == after['prev'], '追加时已有行节点一个都没换（不清表体、不闪）',
         '复用 %d/%d' % (after['hit'], after['prev']))
    R.ok(foot0(page)['state'] == 'more', '续载完成后脚注回到「可继续」', foot0(page)['text'])

    # ══════════ C. 连点 5 次只增一批（busy 去重）══════════
    n2 = rows0(page)
    page.evaluate("""() => {
      const b = document.querySelector('#langFoot-0 [data-tb]');
      for (let i = 0; i < 5; i++) b.click();      /* 同一个 tick 连点五下 */
    }""")
    page.wait_for_timeout(900)
    n3 = rows0(page)
    R.ok(n3 - n2 <= 60, '连点五下最多只补一批（重复请求被吃掉）', '%d → %d' % (n2, n3))
    dup = page.evaluate("""() => {
      const ns = Array.from(document.querySelectorAll('#langTable-0 tbody tr')).map(r => r.dataset.song);
      return { n: ns.length, uniq: new Set(ns).size };
    }""")
    R.ok(dup['n'] == dup['uniq'], '已载入的行没有重复曲目', '%d 行 / %d 唯一' % (dup['n'], dup['uniq']))

    # ══════════ D. 排序：行数不变、真有序、不整表清空 ══════════
    page.evaluate("() => { window.__lb2 = Array.from(document.querySelectorAll('#langTable-0 tbody tr')); }")
    page.evaluate("() => document.querySelector('#langTable-0 th[data-sort=\"name\"]').click()")
    page.wait_for_timeout(800)
    srt = page.evaluate("""() => {
      const rs = Array.from(document.querySelectorAll('#langTable-0 tbody tr'));
      const nm = rs.map(r => r.dataset.song);
      return { n: rs.length, sorted: nm.join('|') === nm.slice().sort((x, y) => x.localeCompare(y, 'zh')).join('|'),
               head: nm.slice(0, 3) };
    }""")
    R.ok(srt['n'] == n3, '排序是重排、不是把表收回去重来（行数不变）',
         '%d → %d' % (n3, srt['n']))
    R.ok(srt['sorted'], '按歌名声明的顺序真的有序', str(srt['head']))
    R.ok(page.evaluate("() => document.querySelector('#langTable-0 th[data-sort=\"name\"]').getAttribute('aria-sort')")
         == 'ascending', '表头指示线跟着走（aria-sort=ascending）')

    # ══════════ E. 跳转：落点准、上面几张表立起来、目标表状态重置 ══════════
    page.evaluate("() => window.scrollTo(0, 0)")
    page.wait_for_timeout(500)
    page.evaluate("() => document.querySelectorAll('.mbar')[3].click()")   # 韩语
    page.wait_for_timeout(1500)
    j = page.evaluate(SHAPE)
    t3 = page.evaluate("""() => {
      const r = document.getElementById('langTable-3').getBoundingClientRect();
      const head = document.querySelector('.site-head');
      return { top: Math.round(r.top), headH: head ? head.offsetHeight : 60 };
    }""")
    R.ok(abs(t3['top'] - (t3['headH'] + 20)) <= 14, '点分布条后目标表顶对齐顶栏下沿（±14px）',
         'top=%d 期望≈%d' % (t3['top'], t3['headH'] + 20))
    R.ok(j['rows'][3] == 8 and j['foot'][3]['state'] == 'end',
         '目标表（韩语 8 首）一次就到底', '%d 行 / %s' % (j['rows'][3], j['foot'][3]['state']))
    R.ok(j['rows'][0] >= 48 and j['rows'][1] >= 48,
         '被跳过的上面几张表也立起了第一批（否则落点会偏）',
         str(j['rows']))
    R.ok(j['foot'][0]['state'] in ('more', 'end'), '跳转没把别的表弄成错误态', str(j['foot'][0]))

    # ══════════ F. 到顶：按钮消失、文案「已全部载入」、再点无变化 ══════════
    small = page.evaluate("""() => {
      const f = document.getElementById('langFoot-3');
      return { state: f.dataset.state, text: f.textContent.trim(), btn: !!f.querySelector('[data-tb]') };
    }""")
    R.ok(small['state'] == 'end' and '已全部载入' in small['text'] and not small['btn'],
         '全部载入后：脚注写「已全部载入」、按钮消失', small['text'])
    page.evaluate("() => { const f = document.getElementById('langFoot-3'); f.dispatchEvent(new MouseEvent('click', {bubbles: true})); }")
    page.wait_for_timeout(300)
    R.ok(page.evaluate("() => document.querySelectorAll('#langTable-3 tbody tr').length") == 8,
         '到底之后再点也不会多出行')

    # ══════════ G. 失败 + 重试（注入一次异常）══════════
    page.evaluate("""() => {
      window.__origFill = window.SUIStage.fillSongs;
      window.SUIStage.fillSongs = function () { throw new Error('SIMSG'); };
    }""")
    page.evaluate("() => document.getElementById('langFoot-0').scrollIntoView({block:'center'})")
    page.wait_for_timeout(400)
    page.evaluate("() => document.querySelector('#langFoot-0 [data-tb=more]') && document.querySelector('#langFoot-0 [data-tb=more]').click()")
    page.wait_for_timeout(700)
    err = page.evaluate("""() => {
      const f = document.getElementById('langFoot-0');
      return { state: f.dataset.state, text: f.textContent.trim().replace(/\\s+/g, ' '),
               retry: !!f.querySelector('[data-tb=retry]'),
               rows: document.querySelectorAll('#langTable-0 tbody tr').length };
    }""")
    R.ok(err['state'] == 'error' and err['retry'], '建行抛错时脚注给「重试」', err['text'][:40])
    R.ok(err['rows'] >= 48, '失败这一批不影响已经建好的行', '%d 行' % err['rows'])
    page.evaluate("() => { window.SUIStage.fillSongs = window.__origFill; }")
    page.click('#langFoot-0 [data-tb=retry]')
    page.wait_for_timeout(900)
    ok2 = page.evaluate("""() => {
      const f = document.getElementById('langFoot-0');
      const ns = Array.from(document.querySelectorAll('#langTable-0 tbody tr')).map(r => r.dataset.song);
      return { state: f.dataset.state, rows: ns.length, uniq: new Set(ns).size };
    }""")
    R.ok(ok2['state'] == 'more' and ok2['rows'] > err['rows'],
         '点重试接着往下走（不重复、不跳过）',
         '%d → %d 行 / %s' % (err['rows'], ok2['rows'], ok2['state']))
    R.ok(ok2['rows'] == ok2['uniq'], '重试之后也没有重复行', '%d / %d' % (ok2['rows'], ok2['uniq']))

    # ══════════ H. 空列表状态（临时塞一个 0 首的语种）══════════
    page.evaluate("""() => {
      window.SUI.songs.langs.push({ lang: '世界语', count: 0 });
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }""")
    page.wait_for_timeout(900)
    empty = page.evaluate("""() => {
      const t = document.querySelectorAll('#view table.tbl');
      const last = t[t.length - 1];
      const wrap = last.closest('.tbl-wrap');          /* 脚注是 .tbl-wrap 的下一个兄弟 */
      const f = wrap ? wrap.nextElementSibling : null;
      return { tables: t.length, rows: last.tBodies[0].rows.length,
               state: f ? f.dataset.state : '—', text: f ? f.textContent.trim() : '' };
    }""")
    R.ok(empty['tables'] == 5 and empty['rows'] == 0 and empty['state'] == 'empty',
         '0 首的语种：表格留空、脚注进「空列表」态', str(empty))
    R.ok('还没有收录' in empty['text'], '空列表文案说清原因', empty['text'])
    page.evaluate("""() => {
      window.SUI.songs.langs.pop();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }""")
    page.wait_for_timeout(600)

    # ══════════ I. 离开再回来：加载状态重置 ══════════
    sitelib.goto(page, URL + '#/songs')
    page.wait_for_timeout(500)
    sitelib.goto(page, URL + '#/languages')
    page.wait_for_timeout(700)
    back = page.evaluate(SHAPE)
    R.ok(back['rows'][0] <= 48 and back['all'] == back['rows'][0],
         '换页回来：行数与状态都从头开始', '第一张表 %d 行 / 全页 %d' % (back['rows'][0], back['all']))
    R.ok(back['foot'][0]['state'] == 'more', '回来之后脚注是可继续状态', str(back['foot'][0]))

    # ══════════ J. 向上滚过一张没载完的表：不许在背后塞行 ══════════
    # 越过脚注：让脚注落到视口上方（用户正往上走的那种状态）
    scroll_to(page, "document.getElementById('langFoot-0').getBoundingClientRect().top"
                    " + scrollY + 300")
    page.wait_for_timeout(400)
    y0 = page.evaluate("() => Math.round(scrollY)")
    r0 = rows0(page)
    page.mouse.move(720, 300)
    page.mouse.wheel(0, -260)          # 往上
    page.wait_for_timeout(700)
    up = page.evaluate("() => ({ y: Math.round(scrollY), rows: document.querySelectorAll('#langTable-0 tbody tr').length })")
    R.ok(up['y'] <= y0 + 4, '向上滚不会被拽下去', '%d → %d' % (y0, up['y']))
    R.ok(up['rows'] == r0, '脚注已在视口上方时不再续载（不往背后塞行）',
         '%d → %d 行' % (r0, up['rows']))

    # ══════════ K. 真实滚轮：滚到脚注会自动续 ══════════
    # 像用户那样一格一格往下滚（不点按钮）：滚到脚注附近应当自己续。
    # 不能「先精确定位到折线再滚一格」—— 定位那一跳本身就会触发续载，
    # 之后位置全变了，测出来永远是失败。
    scroll_to(page, "document.getElementById('langTable-0').getBoundingClientRect().top + scrollY")
    page.wait_for_timeout(300)
    before_k = rows0(page)
    page.mouse.move(720, 500)
    grew = False
    for _ in range(30):
        page.mouse.wheel(0, 400)
        page.wait_for_timeout(160)
        if rows0(page) > before_k:
            grew = True
            break
    after_k = rows0(page)
    R.ok(grew and after_k > before_k, '滚到脚注附近自动续下一批（不用点按钮）',
         '%d → %d 行' % (before_k, after_k))

    # ══════════ L. 窄屏与减弱动效 ══════════
    mobile = browser.new_context(viewport={'width': 390, 'height': 844})
    mp = mobile.new_page()
    sitelib.goto(mp, URL + '#/languages')
    mp.wait_for_timeout(700)
    mv = mp.evaluate("""() => ({
      rows: document.querySelectorAll('#langTable-0 tbody tr').length,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      foot: (() => { const f = document.getElementById('langFoot-0');
        return f ? { state: f.dataset.state, h: Math.round(f.getBoundingClientRect().height) } : null; })(),
    })""")
    R.ok(mv['rows'] > 0 and mv['over'] <= 0, '390 宽：首批照建、无横向溢出',
         '%d 行 / 溢出 %d' % (mv['rows'], mv['over']))
    R.ok(mv['foot'] and mv['foot']['h'] >= 40, '脚注在窄屏也有稳定高度（切换状态不跳）',
         str(mv['foot']))
    mobile.close()

    rm = browser.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    rp = rm.new_page()
    sitelib.goto(rp, URL + '#/languages')
    rp.wait_for_timeout(700)
    rv = rp.evaluate("""() => {
      const t = document.getElementById('langTable-0');
      const r0 = t.tBodies[0].rows[0];
      return { rows: t.tBodies[0].rows.length, op: r0 ? getComputedStyle(r0).opacity : '0' };
    }""")
    R.ok(rv['rows'] > 0 and float(rv['op']) > 0.9, '减弱动效下首批行直接可见（不被藏住）',
         '%d 行 / opacity %s' % (rv['rows'], rv['op']))
    rm.close()

    ok = R.summary()
    browser.close()
    if SRV:
        SRV.shutdown()
    sys.exit(0 if ok else 1)
