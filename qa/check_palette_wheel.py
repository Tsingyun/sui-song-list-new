# -*- coding: utf-8 -*-
"""全局检索面板（.pal）里的滚轮不许触发首页「01 数字」的强制翻页/过场。

为什么要单独守：首页滚轮分页是 window 级监听 + preventDefault，
它判断「有弹层打开就别接管」原先只认内联 `document.body.style.overflow`；
而检索面板是用 `html.is-pal { overflow:hidden }` 这条 **CSS 类** 锁滚动的，
内联是空的 -> 判据失效 -> 面板里往下翻搜索结果，页面在背后播 1500ms 过场、
或者已经进卡片区时直接换卡。

守的东西：
  · 面板打开时（起始屏 / 已进卡片区两种位置），在面板上滚轮：
    scrollY 不动、figs.engaged 不启动、idx 不变、面板仍开着；
  · 同一格滚轮要真的滚在结果列表上（.pal-results.scrollTop 增长），
    不是被整体吞掉 —— 「不翻页」不能靠把滚轮吃掉换来；
  · 对照组：面板关掉后同一位置滚一格，过场照常播（别把分页修废了）；
  · 两种锁法都认：内联 style 锁的模态本来就放行，这里顺带断言前提。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('检索面板内的滚轮不触发首页翻页')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

FIGS = """() => {
  const f = window.__homeFigs && window.__homeFigs.get();
  return f ? { bound: f.bound, idx: f.idx, engaged: f.engaged,
               busy: f.busy, targets: f.targets, y: window.scrollY } : null;
}"""

PAL = """() => {
  const p = document.getElementById('palResults');
  if (!p) return null;
  const res = document.getElementById('palResults');
  return {
    exists: true,
    hidden: p.hasAttribute('hidden'),
    open: document.getElementById('palInput').getAttribute('aria-expanded') === 'true',
    isPal: document.documentElement.classList.contains('is-pal'),
    inlineLock: document.body.style.overflow || '',
    bodyOverflow: getComputedStyle(document.body).overflow,
    rows: res ? res.querySelectorAll('.pal-item').length : 0,
    resTop: res ? res.scrollTop : -1,
    resMax: res ? res.scrollHeight - res.clientHeight : -1
  };
}"""


def wheel_at(page, sel, dy):
    """把鼠标放到 sel 上再滚 —— 事件 target 必须是面板内部元素，否则测不到真场景。"""
    box = page.locator(sel).first.bounding_box()
    if not box:
        return False
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    page.mouse.wheel(0, dy)
    page.wait_for_timeout(140)
    return True


def wheel_viewport(page, dy, vp):
    """在视口内滚一格 —— 真实用户的鼠标不可能落到视口外。

    ⚠️ 别用 .stack 的 bounding_box 当落点：它在文档里从 y≈2626 起，master
    mouse.move 到视口外之后滚轮事件会落空（实测只走原生 300px、翻页不接管），
    那不是被测代码的问题，是测试自己站错了位置。"""
    page.mouse.move(vp['width'] / 2, vp['height'] * 0.62)
    page.mouse.wheel(0, dy)
    page.wait_for_timeout(140)


def open_pal(page):
    page.evaluate("() => window.SUIPalette.open()")
    page.wait_for_timeout(360)


def run(vw_name, vp):
    tag = '[%s %dx%d] ' % (vw_name, vp['width'], vp['height'])
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    page = b.new_context(viewport=vp).new_page()
    sitelib.goto(page, URL + '#/')
    page.wait_for_timeout(1400)

    f0 = page.evaluate(FIGS)
    R.ok(f0 and f0['bound'] and f0['y'] < 8,
         tag + '起始屏就位（y=0，翻页已挂载）', 'y=%s' % (f0 and f0['y']))

    # ── 场景 A：起始屏 + 面板打开 ────────────────────────────────────
    open_pal(page)
    # 空查询展示短推荐区，切到歌曲分类以形成可滚动列表。
    page.locator('#palInput').fill('爱')
    page.locator('.pal-tabs [data-pal-scope="songs"]').click()
    page.locator('.pal-item').nth(10).wait_for()
    st = page.evaluate(PAL)
    R.ok(st and not st['hidden'] and st['open'], tag + '检索面板已打开')
    R.ok(st and st['isPal'] and st['inlineLock'] == '',
         tag + '面板是靠 CSS 类 is-pal 锁滚动（内联为空，正是旧判据漏掉的那条）',
         'inline=%r body.overflow=%s' % (st and st['inlineLock'], st and st['bodyOverflow']))
    R.ok(st and st['rows'] > 0, tag + '歌曲分类有结果行', 'rows=%s' % (st and st['rows']))
    R.ok(st and st['resMax'] > 0, tag + '结果列表本身可滚（否则下面测不出列表在滚）',
         'resMax=%s' % (st and st['resMax']))

    before = page.evaluate(PAL)
    for _ in range(3):                      # 连滚三格：真实用户不会只滚一格
        wheel_at(page, '.pal-results', 300)
    page.wait_for_timeout(900)
    mid = page.evaluate(PAL)
    fA = page.evaluate(FIGS)

    R.ok(fA and abs(fA['y'] - f0['y']) <= 1, tag + '面板里滚 3 格：页面 scrollY 纹丝不动',
         'y=%s → %s' % (f0['y'], fA and fA['y']))
    R.ok(fA and fA['engaged'] is False, tag + '面板里滚 3 格：过场没被启动（engaged=false）')
    R.ok(fA and fA['engaged'] is False and fA['idx'] in (-1, 0),
         tag + '面板里滚 3 格：没进接管态', 'idx=%s engaged=%s' % (fA and fA['idx'], fA and fA['engaged']))
    R.ok(mid and mid['open'] and not mid['hidden'], tag + '面板仍开着（没被滚轮事件影响）')
    R.ok(mid and before and mid['resTop'] > before['resTop'],
         tag + '那 3 格滚轮真的滚在结果列表上',
         'resTop %s → %s' % (before and before['resTop'], mid and mid['resTop']))

    # ── 场景 B：面板里输入关键词后再滚 ──────────────────────────────
    page.locator('#palInput').fill('月')
    page.wait_for_timeout(300)
    fb = page.evaluate(FIGS)
    for _ in range(2):
        wheel_at(page, '.pal-results', 300)
    page.wait_for_timeout(700)
    fc = page.evaluate(FIGS)
    R.ok(fc and abs(fc['y'] - fb['y']) <= 1 and fc['engaged'] is False,
         tag + '输入关键词后再滚 2 格：仍不翻页',
         'y=%s → %s engaged=%s' % (fb['y'], fc and fc['y'], fc and fc['engaged']))

    page.keyboard.press('Escape')
    page.wait_for_timeout(360)
    st2 = page.evaluate(PAL)
    R.ok(st2 and (st2['hidden'] or not st2['open']), tag + 'Esc 关闭面板')

    # ── 场景 C：已进入卡片区时打开面板滚，不许换卡 ────────────────────
    page.evaluate("scrollTo({top: window.__homeFigs.get().targets[0] - 100, behavior: 'instant'})")
    page.wait_for_timeout(300)
    wheel_viewport(page, 300, vp)
    page.wait_for_timeout(2200)
    f1 = page.evaluate(FIGS)
    R.ok(f1 and f1['engaged'] and f1['idx'] == 0, tag + '对照组：面板关闭时接近数字区可进入第一张卡',
         'y=%s idx=%s engaged=%s' % (f1 and f1['y'], f1 and f1['idx'], f1 and f1['engaged']))

    open_pal(page)
    wheel_at(page, '.pal-results', 300)
    wheel_at(page, '.pal-results', 300)
    page.wait_for_timeout(900)
    f2 = page.evaluate(FIGS)
    R.ok(f2 and f2['idx'] == f1['idx'] and abs(f2['y'] - f1['y']) <= 1,
         tag + '卡片区里开面板滚 2 格：不换卡、不位移',
         'idx %s → %s / y %s → %s' % (f1['idx'], f2 and f2['idx'], f1['y'], f2 and f2['y']))
    page.keyboard.press('Escape')
    page.wait_for_timeout(360)

    # ── 场景 D：关掉面板后再滚，分页必须还在（没被修废）────────────────
    y_before = page.evaluate('() => window.scrollY')
    wheel_viewport(page, 300, vp)
    page.wait_for_timeout(1200)
    f3 = page.evaluate(FIGS)
    R.ok(f3 and f3['idx'] == f1['idx'] + 1 and f3['y'] > y_before + 200,
         tag + '面板关闭后同一位置滚一格：正常翻到下一张卡（分页没被修废）',
         'idx %s → %s / y %s → %s' % (f1['idx'], f3 and f3['idx'], y_before, f3 and f3['y']))

    b.close()


with sync_playwright() as p:
    run('desktop', {'width': 1440, 'height': 900})
    run('tablet', {'width': 820, 'height': 1180})

ok = R.summary()
sys.exit(0 if ok else 1)
