# -*- coding: utf-8 -*-
"""点歌统计回归：最近点歌排序 + 占比计算（含边界用例）。

覆盖：
  A. floor_shares / _board 单元边界：总点歌数 0、单人、少量点歌、并列排名、完整榜单总和 100%；
  B. 真实数据：2 次点歌不再 0%，1 次点歌不再独吞大余数，所有榜单总和 100%；
  C. 浏览器：榜单「最近点歌」列点表头降序/升序、最近 15 天表、速览「最近点歌」卡片、
     总榜展开后的占比显示。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts'))
import sitelib  # noqa: E402
from sitegen import reqstats  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('点歌统计排序与占比')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


# ── A. 单元边界 ──────────────────────────────────────────────────────────
R.ok(reqstats.floor_shares([], 1000) == [], '空榜单返回空列表')
R.ok(reqstats.floor_shares([0, 0, 0], 1000) == [0, 0, 0], '总点歌数 0 → 全 0%')
R.ok(reqstats.floor_shares([2], 1000) == [1000], '单人 100%')

few = reqstats.floor_shares([2, 1], 1000)
R.ok(sum(few) == 1000 and few[0] == 667 and few[1] == 333,
     '少量点歌 2:1 → 66.7% / 33.3%', str(few))

flat = reqstats.floor_shares([1] * 93, 1000)
R.ok(sum(flat) == 1000 and min(flat) >= 10 and max(flat) <= 11,
     '93 人并列各 1 次：总和 100%，无人 0%、无人虚高', 'min=%s max=%s sum=%s' % (min(flat), max(flat), sum(flat)))

tie_board = reqstats._board({'乙': 2, '甲': 2, '丙': 2, '丁': 1})
R.ok([x['n'] for x in tie_board] == ['丁', '丙', '乙', '甲'] or
     [x['n'] for x in tie_board] == ['丙', '乙', '甲', '丁'],
     '并列按名字 tiebreak 稳定', str([x['n'] for x in tie_board]))
R.ok(abs(sum(x['pct'] for x in tie_board) - 100) < 1e-9 and all(x['pct'] > 0 for x in tie_board),
     '并列榜单占比均非 0 且总和 100%', str([(x['n'], x['pct']) for x in tie_board]))

# ── B. 真实数据 ──────────────────────────────────────────────────────────
p = reqstats.build_request_payload()
total = p['boards']['total']
tot_pct = sum(r['pct'] for r in total)
R.ok(abs(tot_pct - 100) < 1e-6, '总榜占比总和 100%', '%.4f' % tot_pct)
R.ok(all(r['pct'] > 0 for r in total if r['c'] > 0), '总榜无「点过歌却 0%」的行')
twos = [r['pct'] for r in total if r['c'] == 2]
ones = [r['pct'] for r in total if r['c'] == 1]
R.ok(twos and all(0.2 <= x <= 0.3 for x in twos), '点歌 2 次的观众占比约 0.2%（非 0%）', str(sorted(set(twos))))
R.ok(ones and max(ones) <= 0.2, '点歌 1 次不会独吞大余数', 'max=%s' % max(ones))
for kind, board in [('song', p['boards']['song'])] + \
                   [('monthly/' + k, v) for k, v in p['boards']['monthly'].items()] + \
                   [('quarterly/' + k, v) for k, v in p['boards']['quarterly'].items()] + \
                   [('yearly/' + k, v) for k, v in p['boards']['yearly'].items()]:
    s = sum(r['pct'] for r in board)
    if board:
        R.ok(abs(s - 100) < 1e-6, '榜单 %s 占比总和 100%%' % kind, '%.4f' % s)

# ── C. 浏览器 ────────────────────────────────────────────────────────────
with sync_playwright() as pw:
    b = pw.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_page(viewport={'width': 1600, 'height': 1000})
    sitelib.goto(pg, URL + '#/requests?kind=total')
    pg.wait_for_timeout(1100)

    def dates(sel):
        return js(pg, """Array.prototype.slice.call(document.querySelectorAll('%s')).map(function (r) {
            return r.cells[r.cells.length - 1].getAttribute('data-v') || '';
        })""" % sel)

    rd = dates('#recentTable tbody tr')
    R.ok(len(rd) > 0 and rd == sorted(rd, reverse=True),
         '最近 15 天表按最后点歌日由近到远', str(rd[:6]))

    cards = js(pg, """(() => {
        var box = Array.prototype.slice.call(document.querySelectorAll('.req-brief-card'))
          .filter(function (e) { return e.querySelector('.req-brief-head').textContent.trim() === '最近点歌'; })[0];
        return box ? Array.prototype.slice.call(box.querySelectorAll('.rb-sub')).map(function (e) {
            return e.textContent.trim();
        }) : [];
    })()""")
    R.ok(len(cards) >= 2, '速览「最近点歌」卡片存在', str(cards))
    nums = [0 if c == '今天' else (1 if c == '昨天' else int(c.replace(' 天前', ''))) for c in cards]
    R.ok(nums == sorted(nums), '速览「最近点歌」由近到远（天数递增）', str(cards))

    pg.click('#boardTable th[data-sort="last"]')
    pg.wait_for_timeout(900)
    d1 = dates('#boardTable tbody tr')
    R.ok(len(d1) > 0 and d1 == sorted(d1, reverse=True),
         '点「最近点歌」表头一次 → 由近到远降序', str(d1[:6]))
    R.ok(d1[0] == max(p['lastDates'].values()), '第一行是全站最近点歌日', d1[0])

    pg.click('#boardTable th[data-sort="last"]')
    pg.wait_for_timeout(900)
    d2 = dates('#boardTable tbody tr')
    R.ok(len(d2) > 0 and d2 == sorted(d2),
         '再点一次「最近点歌」→ 由远到近升序', str(d2[:6]))

    pg.click('#boardExpand')
    pg.wait_for_timeout(900)
    cells = js(pg, """Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr')).map(function (r) {
        return [r.dataset.aud, Number(r.cells[2].innerText.trim()), parseFloat(r.cells[3].innerText.trim())];
    })""")
    shown = sum(c[2] for c in cells)
    R.ok(abs(shown - 100) < 0.2, '展开全表显示的占比总和约 100%', '%.2f' % shown)
    R.ok(all(c[2] > 0 for c in cells), '展开全表无 0% 行')
    twos_ui = [c[2] for c in cells if c[1] == 2]
    R.ok(twos_ui and all(0.2 <= x <= 0.3 for x in twos_ui),
         'UI 中点歌 2 次显示 0.2%（不是 0%）', str(sorted(set(twos_ui))))
    R.ok(max(c[2] for c in cells if c[1] == 1) <= 0.3,
         'UI 中点歌 1 次无虚高', 'max=%s' % max(c[2] for c in cells if c[1] == 1))
    b.close()

R.summary()
