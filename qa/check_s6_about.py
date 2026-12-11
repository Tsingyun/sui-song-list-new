# -*- coding: utf-8 -*-
"""S6 关于页 + 音乐馆 v5 验收。

关于页：
  A. 结构（舞台版面 / 页头 / 描边行 / 锚点 / 指标条 / 四章节旗）
  B. 原有内容一个没丢（立绘 / 设定表 / 四张插画 / 版权页 / 链接 / 历代界面）
  C. 更新日志默认 8 条 + 展开全部 / 收起
  D. 无障碍、动效、卫生

音乐馆：
  E. 外壳并入 v5 语言（档案号 / 实色 + 描边标题 / 分类编号）
  F. 强调色全线换成绯红（页面里不能再出现黄铜）
  G. 详情面板是纸面档案卡（底色 / 顶线 / 墨字）
  H. 移动端
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('S6 关于页 + 音乐馆 v5')

BRASS = 'rgb(217, 179, 108)'      # 旧的档案室黄铜
ACCENT = 'rgb(217, 84, 74)'       # 深色主题绯红（黑场上）
PAPER = 'rgb(246, 243, 235)'      # 纸面档案卡底色
PAPER_INK = 'rgb(21, 21, 19)'     # 纸面上的墨


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    # ══════════════════════════ 关于页 ══════════════════════════
    sitelib.goto(pg, URL + '#/about')
    pg.wait_for_timeout(1200)

    # ── A 结构 ──
    R.ok(js(pg, "document.documentElement.classList.contains('is-stage')"), '关于页是 v5 舞台版面')
    R.ok(js(pg, "!!document.querySelector('.pg-head')"), '有黑场页头')
    R.ok(js(pg, "!!document.querySelector('.pgh-title .t-stroke')"), '页头有描边标题行')
    R.ok(js(pg, "!!document.querySelector('.pgh-anchor .pgh-num')"), '页头有巨型锚点数字')
    R.ok(js(pg, "(document.querySelector('.pgh-no')||{}).textContent||''")
           .replace(' ', '') == 'ARCHIVE09/09', '档案号是 ARCHIVE 09 / 09')
    R.ok(js(pg, "document.querySelectorAll('.pgh-stat').length") == 2,
         '页头指标两格（首收录 / 次演唱）')
    R.ok(js(pg, "document.documentElement.scrollWidth <= window.innerWidth + 1"), '桌面无横向溢出')

    # ── B 四个章节 ──
    ids = js(pg, "Array.from(document.querySelectorAll('.pg-sec')).map(s => s.id)")
    R.ok(ids == ['ab-profile', 'ab-gallery', 'ab-colophon', 'ab-log'],
         '四个章节顺序正确（%s）' % '/'.join(ids))
    R.ok(js(pg, "document.querySelectorAll('.pg-sec > .sec-flag').length") == 4, '四个章节旗')

    # ── B 原有内容 ──
    R.ok(js(pg, """(() => { const i = document.querySelector('.sui-profile-photo img');
                            return !!i && i.complete && i.naturalWidth > 0; })()"""),
         '角色立绘已加载')
    R.ok(js(pg, "document.querySelectorAll('.sui-profile-table > div').length") == 7,
         '设定表 7 行（种族 / 出道 / 生日 / 粉丝名 / 偏好 / 代表色 / 形象设计）')
    R.ok(js(pg, "!!document.querySelector('.sui-profile-quote')"), '口号在')
    R.ok(js(pg, "document.querySelectorAll('.sui-gallery-item').length") == 4, '画廊四张插画')
    R.ok(js(pg, """(() => Array.from(document.querySelectorAll('.sui-gallery-item img'))
                        .every(i => i.complete && i.naturalWidth > 0))()"""),
         '四张插画全部加载成功')
    R.ok(js(pg, "document.querySelectorAll('#ab-colophon .about-block').length") == 2,
         '版权页两个栏块')
    R.ok(js(pg, "document.querySelectorAll('#ab-colophon .link-list a').length") == 4,
         '链接列表 4 条')
    R.ok(js(pg, """(() => Array.from(document.querySelectorAll('#ab-colophon a[target=_blank]'))
                        .every(a => (a.rel||'').indexOf('noopener') !== -1))()"""),
         '外链全部带 rel=noopener')

    # ── C 更新日志 ──
    # 只数「当前可见」的条目：#chlogRest 收起时里面的 li 仍在 DOM 里，
    # querySelectorAll 会把它们全数出来，display:none 的 rect 又是 0。
    def visible_logs():
        return js(pg, """(() => Array.from(document.querySelectorAll('#ab-log .about-block:first-child .chlog li'))
                              .filter(li => li.getBoundingClientRect().height > 0).length)()""")

    n_first = visible_logs()
    # 总条数不写死：日志每加一条就得改测试，是脆弱断言。
    # 改成「收起区条数 + 默认可见条数」，按钮文案必须与之相等 —— 依然严格，但不怕加日志。
    n_rest = js(pg, "document.querySelectorAll('#chlogRest li').length")
    n_total_expect = n_first + n_rest
    R.ok(n_first == 8, '更新日志默认显示 8 条（实得 %s）' % n_first)
    R.ok(js(pg, "document.getElementById('chlogRest').hidden"), '其余条目默认收起')
    R.ok(js(pg, "getComputedStyle(document.getElementById('chlogRest')).display") == 'none',
         '收起区 display:none 真的生效')
    R.ok(js(pg, "document.getElementById('chlogExpand').tagName") == 'BUTTON',
         '展开按钮是真 <button>')
    total = js(pg, "document.getElementById('chlogExpand').textContent")
    R.ok(str(n_total_expect) in total, '按钮文案带总条数（%s）' % total.strip())

    pg.click('#chlogExpand')
    pg.wait_for_timeout(300)
    R.ok(not js(pg, "document.getElementById('chlogRest').hidden"), '点开后展开')
    R.ok(js(pg, "getComputedStyle(document.getElementById('chlogRest')).display") != 'none',
         '展开后 display 不是 none')
    n_all = visible_logs()
    R.ok(n_all == n_total_expect, '展开后共 %s 条（实得 %s）' % (n_total_expect, n_all))
    R.ok('收起' in js(pg, "document.getElementById('chlogExpand').textContent"), '按钮文案变成「收起」')
    R.ok(js(pg, "document.querySelectorAll('#ab-log .about-block:last-child .chlog li').length") == 7,
         '「历代界面」7 条独立保留')

    pg.click('#chlogExpand')
    pg.wait_for_timeout(300)
    R.ok(js(pg, "document.getElementById('chlogRest').hidden"), '再点收起')
    R.ok(visible_logs() == 8, '收起后回到 8 条')

    # 版本号列等宽（只量可见的 —— 收起区里的 display:none，rect 宽度是 0）
    R.ok(js(pg, """(() => { const d = Array.from(document.querySelectorAll('#ab-log .cl-date'))
                              .filter(x => x.getBoundingClientRect().width > 0);
                            if (d.length < 3) return false;
                            const w = d.map(x => Math.round(x.getBoundingClientRect().width));
                            return Math.max.apply(null, w) - Math.min.apply(null, w) <= 1; })()"""),
         '更新日志版本号 / 日期列等宽对齐')

    # ── D 动效 ──
    R.ok(js(pg, "document.querySelectorAll('.is-in, .fx-in, [data-fx-in]').length > 0"),
         '入场动效已挂上（reveal / count 生效）')
    R.ok(js(pg, """(() => { const n = document.querySelector('.pgh-num');
                            return !!n && n.textContent.replace(/[^0-9]/g, '') !== ''; })()"""),
         '锚点数字已滚到位（有数字）')

    # ── 换页回来干净 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(700)
    sitelib.goto(pg, URL + '#/about')
    pg.wait_for_timeout(900)
    R.ok(js(pg, "document.querySelectorAll('.pg-sec').length") == 4, '换页回来仍是四个章节（无堆积）')
    R.ok(js(pg, "document.getElementById('chlogRest').hidden"), '换页回来日志回到收起态')

    # ══════════════════════════ 音乐馆 ══════════════════════════
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(3000)

    # ── E 外壳 ──
    R.ok(js(pg, "(document.querySelector('.museum-kicker b')||{}).textContent||''")
           .replace(' ', '') == 'ARCHIVE08/09', '顶栏档案号是 ARCHIVE 08 / 09')
    R.ok(js(pg, "(document.querySelector('.museum-title .t-line')||{}).textContent||''") == '岁己SUI',
         '标题实色行是「岁己SUI」')
    R.ok(js(pg, "(document.querySelector('.museum-title .t-stroke')||{}).textContent||''") == '音乐档案馆',
         '标题描边行是「音乐档案馆」')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.museum-title .t-stroke')).color")
           == 'rgba(0, 0, 0, 0)', '描边行文字是透明的（只有描边）')
    R.ok(js(pg, "!!document.querySelector('.museum .mu-demo')"), 'DEMO 标识仍在')
    # 音乐馆 HUD 的版本号跟界面版本走（构建期注入），不再写死 v5.0 ——
    # 断言只保证「它和页脚版本是同一个」，升版后不需要改测试。
    R.ok(js(pg, "(document.querySelector('.museum-ver')||{}).textContent||''") ==
         js(pg, "((document.querySelector('.foot-ver')||{}).textContent||'').replace('界面版本 ','')"),
         '音乐馆版本号与界面版本一致')

    # ── 分类编号 ──
    ncat = js(pg, "document.querySelectorAll('.mu-cat').length")
    R.ok(ncat == 7, '分类 tab 7 个（实得 %s）' % ncat)
    nos = js(pg, "Array.from(document.querySelectorAll('.mu-cat i')).map(x => x.textContent)")
    R.ok(nos == ['01', '02', '03', '04', '05', '06', '07'], '分类编号 01–07（%s）' % ' '.join(nos))
    R.ok(js(pg, "document.querySelector('.mu-cat.active').dataset.cat") == 'all', '默认激活「全部」')

    # ── F 强调色全线绯红 ──
    R.ok(js(pg, """(() => { const s = getComputedStyle(document.querySelector('.museum'));
                            return s.getPropertyValue('--mu-accent').trim(); })()""") == '#d9544a',
         '--mu-accent 是 #d9544a')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-cat.active')).color") == ACCENT,
         '激活分类字色是绯红')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.museum-count')).color")
           == 'rgba(217, 84, 74, 0.88)', '状态行计数是绯红')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.museum-kicker b')).color")
           != BRASS, '档案号不是黄铜')
    # 全页扫一遍：不许再出现黄铜色
    brass = js(pg, """(() => { const hit = [];
        document.querySelectorAll('.museum, .museum *').forEach(el => {
          const s = getComputedStyle(el);
          [s.color, s.backgroundColor, s.borderTopColor, s.borderBottomColor,
           s.borderLeftColor, s.borderRightColor].forEach(c => {
            if (c && c.indexOf('217, 179, 108') !== -1) hit.push(el.className + ' :: ' + c);
          });
        });
        return hit; })()""")
    R.ok(len(brass) == 0, '页面里已无黄铜色残留（命中 %d）' % len(brass))
    # 源码里也不该再有旧色
    R.ok(js(pg, """fetch('assets/museum/museum.js').then(r => r.text())
                      .then(t => t.indexOf('e2bd78') === -1)""") is True,
         'museum.js 里的选中框已不是黄铜 0xe2bd78')

    # ── G 详情面板是纸面档案卡 ──
    rect = js(pg, """(() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                          return [r.left, r.top, r.right, r.bottom]; })()""")
    cells = js(pg, "window.__museum.debug().screen")
    # screen 里可能有 null 占位（被裁掉的格子），必须先滤掉再取坐标
    tg = [c for c in cells if c and rect[0] + 60 < c['x'] < rect[2] - 60
          and rect[1] + 60 < c['y'] < rect[3] - 60]
    R.ok(len(tg) >= 3, '画布内可点唱片 %d 张' % len(tg))
    c = tg[len(tg) // 2]
    pg.mouse.click(c['x'], c['y'])
    pg.wait_for_timeout(400)
    pg.mouse.click(c['x'], c['y'])
    pg.wait_for_timeout(1500)
    R.ok(js(pg, "!document.getElementById('muDetail').hidden"), '双击打开详情')

    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-detail')).backgroundColor") == PAPER,
         '详情面板底色是纸面 #f6f3eb')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-detail')).color") == PAPER_INK,
         '详情面板字色是墨色')
    R.ok(js(pg, """(() => { const s = getComputedStyle(document.querySelector('.mu-detail'), '::before');
                            return s.content !== 'none' && s.backgroundColor === 'rgb(174, 49, 50)'; })()"""),
         '面板顶部有一条绯红线（::before）')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-serial')).color") == 'rgb(174, 49, 50)',
         '序号是纸面绯红')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-title')).color") == PAPER_INK,
         '标题是墨色')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.mu-rec-act')).color") == 'rgb(174, 49, 50)',
         '「▶ 录播」是纸面绯红')
    R.ok(js(pg, "document.querySelectorAll('.mu-rec').length > 0"), '演唱记录有行')
    R.ok(js(pg, "document.querySelector('.mu-open-song').href.indexOf('#/song/') !== -1"),
         '「在歌单档案中查看」链接指向 #/song/')
    R.ok(js(pg, "document.querySelector('.mu-detail').getBoundingClientRect().right <= window.innerWidth"),
         '详情面板不超出视口')

    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)
    R.ok(js(pg, "document.getElementById('muDetail').hidden"), 'Esc 关闭详情')

    # 换分类：激活态跟着走
    pg.click('.mu-cat[data-cat="ja"]')
    pg.wait_for_timeout(1200)
    R.ok(js(pg, "document.querySelector('.mu-cat.active').dataset.cat") == 'ja', '切到「日语」')
    R.ok(js(pg, "location.hash.indexOf('cat=ja') !== -1"), 'URL 同步 cat=ja')

    # 搜索不重建输入框（重建会打断 IME、把光标弹到末尾）
    js(pg, "window.__muSearchRef = document.getElementById('muSearch')")
    pg.fill('#muSearch', 'love')
    pg.wait_for_timeout(600)
    R.ok(js(pg, "document.getElementById('muSearch') === window.__muSearchRef"),
         '搜索后输入框节点没被重建')
    R.ok(js(pg, "document.getElementById('muSearch').value") == 'love',
         '搜索后输入框内容还在')

    R.ok(not errs, '全程无控制台报错（%d 条）' % len(errs))
    if errs:
        for e in errs[:6]:
            print('      ' + e)
    ctx.close()

    # ══════════════════════════ H 移动端 ══════════════════════════
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    merrs = []
    mp.on('console', lambda m: merrs.append(m.text) if m.type == 'error' else None)
    mp.on('pageerror', lambda e: merrs.append('pageerror: %s' % e))

    mp.goto(URL + '#/about', wait_until='domcontentloaded', timeout=60000)
    mp.wait_for_timeout(1500)
    R.ok(js(mp, "document.documentElement.scrollWidth <= window.innerWidth + 1"),
         '移动端关于页无横向溢出')
    R.ok(js(mp, "document.querySelectorAll('.pg-sec').length") == 4, '移动端关于页四个章节')

    mp.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    mp.wait_for_selector('.museum.is-ready', timeout=60000)
    mp.wait_for_timeout(3000)
    R.ok(js(mp, "document.documentElement.scrollWidth <= window.innerWidth + 1"),
         '移动端音乐馆无横向溢出')
    R.ok(js(mp, "getComputedStyle(document.querySelector('.museum-title .t-stroke')).display") != 'none',
         '移动端保留描边标题行')
    R.ok(js(mp, "getComputedStyle(document.querySelector('.mu-cat i')).display") == 'none',
         '移动端隐藏分类编号（放不下）')
    R.ok(js(mp, "getComputedStyle(document.querySelector('.mu-cat em')).display") == 'none',
         '移动端隐藏分类计数')

    R.ok(not merrs, '移动端无控制台报错（%d 条）' % len(merrs))
    if merrs:
        for e in merrs[:6]:
            print('      ' + e)
    mctx.close()
    b.close()

R.summary()
sys.exit(0 if all(r[0] for r in R.rows) else 1)
