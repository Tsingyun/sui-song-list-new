# -*- coding: utf-8 -*-
"""首页唱片墙的加载预算验收。

为什么单独一套：这面墙一次要 132 张不同封面，是首页最大的资源开销
（线上实测原版 5.04 MB / 5 秒才亮完）。优化后走 256 小图 + 分批，
但这类「内部实现」很容易在以后改首页时被悄悄退回 640 原图 —— 那种回归
界面上完全看不出来，只有用户觉得「首页又要转半天」。

所以这里守住四件事：
  ① 墙的每一张都必须来自 assets/wall/（不许回退 640 原图）
  ② 总字节与单张体积有预算上限
  ③ 首批在限定时间内就把看得见的墙立起来
  ④ 减弱动效 / 移动端同样成立（格子数不同，策略不能漏）
"""
import sys

sys.path.insert(0, __file__.rsplit('\\', 1)[0])
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

WALL_WAIT = """() => {
  const s = window.__homeStage;
  if (!s) return null;
  const g = s.debug();
  return { slots: g.slots, loaded: g.loaded, lit: g.lit, texSize: g.texSize };
}"""

IMGS = """() => {
  const list = performance.getEntriesByType('resource')
    .filter(e => /\\.webp(\\?|$)/i.test(e.name));
  const wall = list.filter(e => e.name.indexOf('/assets/wall/') >= 0);
  const covers = list.filter(e => e.name.indexOf('/assets/covers/') >= 0);
  const size = e => e.transferSize || e.encodedBodySize || 0;
  const uniqWall = {};
  wall.forEach(e => { uniqWall[e.name] = Math.max(uniqWall[e.name] || 0, size(e)); });
  const vals = Object.values(uniqWall);
  return {
    wallN: Object.keys(uniqWall).length,
    coverN: covers.length,
    wallBytes: vals.reduce((a, b) => a + b, 0),
    wallMax: vals.length ? Math.max.apply(null, vals) : 0,
  };
}"""


WALL_ALL = """() => {
  const s = window.__homeStage;
  if (!s) return false;
  const g = s.debug();
  return g.slots > 0 && g.loaded >= g.slots;
}"""

WALL_AT_LEAST = """(n) => {
  const s = window.__homeStage;
  if (!s) return false;
  return s.debug().loaded >= n;
}"""


def wall_ready(pg, budget=26000):
    """等墙把所有格子填上（分批加载，得等第二批也落地）。"""
    pg.wait_for_function(WALL_ALL, timeout=budget)
    return pg.evaluate(WALL_WAIT)


def check(pg, R, label, want_slots, first_ms):
    d = wall_ready(pg)
    R.ok(d and d["slots"] == want_slots, "%s · 格子数 = %d" % (label, want_slots), str(d))
    R.ok(d and d["loaded"] == d["slots"], "%s · 全部封面加载成功" % label,
         "%s/%s" % (d and d["loaded"], d and d["slots"]))
    R.ok(d and d["texSize"] == 256, "%s · 纹理边长 256" % label, str(d and d["texSize"]))
    # 亮度是 damp 上去的，最远那圈要等 delay（132×14ms≈1.85s）才开始升 ——
    # 「刚加载完就数 lit」只能数到前排，不是墙没亮，是数早了。
    pg.wait_for_timeout(2600)
    lit = pg.evaluate(WALL_WAIT)["lit"]
    R.ok(lit >= want_slots * 0.9, "%s · 九成以上格子已点亮度" % label,
         "%d/%d" % (lit, want_slots))

    m = pg.evaluate(IMGS)
    # ① 不许回退原图：墙用的封面必须全部来自 assets/wall/
    R.ok(m["coverN"] == 0, "%s · 没有任何 640 原图混进墙" % label,
         "covers 请求 %d 条" % m["coverN"])
    # ② 预算：132 张 256 小图实测约 1.15 MB，留 1.8 MB 余量
    R.ok(m["wallBytes"] <= 1.8 * 1048576,
         "%s · 墙总字节在 1.8 MB 内" % label,
         "%.2f MB" % (m["wallBytes"] / 1048576))
    R.ok(m["wallMax"] <= 48 * 1024, "%s · 最大单张不超过 48 KB" % label,
         "%.1f KB" % (m["wallMax"] / 1024))
    R.ok(m["wallN"] >= want_slots * 0.9,
         "%s · 拿到的封面张数够铺满墙" % label, "%d 张" % m["wallN"])
    # ③ 首批必须很快立起来（本地服务，只验有没有分批）
    R.ok(first_ms <= 5000, "%s · 首批封面 5 秒内到位" % label, "%d ms" % first_ms)
    return d, m


def main():
    sitelib.hush_stdout()
    srv, url = sitelib.serve()
    R = sitelib.Report("首页唱片墙加载预算")
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(args=sitelib.GL_ARGS)

            # ── 桌面 ────────────────────────────────────────────────
            ctx = br.new_context(viewport=sitelib.VIEWPORTS["desktop"])
            pg = ctx.new_page()
            pg.goto(url, wait_until="domcontentloaded")
            sitelib.settle(pg)
            # 首批：只等第一批 56 张落地，量一下多久
            pg.wait_for_function(WALL_AT_LEAST, arg=56, timeout=20000)
            first_ms = pg.evaluate("() => Math.round(performance.now())")
            check(pg, R, "桌面", 132, first_ms)
            ctx.close()

            # ── 手机 ────────────────────────────────────────────────
            ctx = br.new_context(viewport=sitelib.VIEWPORTS["mobile"])
            pg = ctx.new_page()
            pg.goto(url, wait_until="domcontentloaded")
            sitelib.settle(pg)
            pg.wait_for_function(WALL_AT_LEAST, arg=20, timeout=20000)
            first_ms = pg.evaluate("() => Math.round(performance.now())")
            check(pg, R, "手机", 70, first_ms)
            ctx.close()

            # ── 减弱动效：不常驻转，但墙照样要满 ──────────────────────
            ctx = br.new_context(viewport=sitelib.VIEWPORTS["desktop"],
                                 reduced_motion="reduce")
            pg = ctx.new_page()
            pg.goto(url, wait_until="domcontentloaded")
            sitelib.settle(pg)
            d = wall_ready(pg)
            R.ok(d and d["loaded"] == d["slots"], "减弱动效 · 墙照样铺满",
                 "%s/%s" % (d and d["loaded"], d and d["slots"]))
            R.ok(d and d["lit"] >= d["slots"] - 2, "减弱动效 · 亮度直接落到终值",
                 "%s/%s" % (d and d["lit"], d and d["slots"]))
            ctx.close()
            br.close()
    finally:
        srv.shutdown()
    sys.exit(0 if R.summary() else 1)


if __name__ == "__main__":
    main()
