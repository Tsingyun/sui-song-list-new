# -*- coding: utf-8 -*-
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
rep = sitelib.Report('S1 专项检查')
URL, SRV = sitelib.setup()
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width':1440,'height':900}).new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:150]) if m.type == 'error' else None)
    # 1. 桌宠彻底消失
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(800)
    rep.ok(pg.evaluate("() => !document.getElementById('petToggle') && !document.getElementById('suiPet')"),
           '骨架里没有桌宠按钮与容器')
    rep.ok(pg.evaluate("() => !document.querySelector('script[type=importmap]')"), '没有 three 的 importmap')
    rep.ok(pg.evaluate("() => performance.getEntriesByType('resource').filter(r => /pet/i.test(r.name)).length === 0"),
           '运行期没有任何 pet 资源请求')
    # 2. 版口与编号
    rep.ok(pg.evaluate("() => !document.querySelector('.page-code')"), '首页是整屏版面，不注入版口行')
    rep.ok(pg.evaluate("() => !!document.querySelector('.hud-code')"), '首页改用舞台 HUD 编号')
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(500)
    code = pg.evaluate("() => document.querySelector('.page-code .pc-no').textContent.trim()")
    rep.ok(code.startswith('ARCHIVE 02'), '歌曲页档案号正确', code)
    sec = pg.evaluate("() => getComputedStyle(document.querySelector('.sec-head .sec-kicker'), '::before').content")
    rep.ok('SEC' in sec or 'counter' in sec, '区块编号由 CSS counter 生成', sec)
    # 3. 字体与 token
    rep.ok(pg.evaluate("() => getComputedStyle(document.body).fontFamily.includes('Noto Sans SC')"),
           '正文用 Noto Sans SC')
    rep.ok(pg.evaluate("() => getComputedStyle(document.querySelector('.page-code')).fontFamily.includes('Oswald')"),
           '版口用 Oswald')
    rep.ok(pg.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--plate').trim() === '#121211'"),
           '舞台黑场 token 就位')
    # 4. 音乐馆仍是真 3D（不是降级网格）
    sitelib.goto(pg, URL + '#/museum')
    pg.wait_for_timeout(2500)
    rep.ok(pg.evaluate("() => !!document.querySelector('.museum-canvas')"), '音乐馆有 WebGL 画布（未降级）')
    rep.ok(pg.evaluate("() => !document.querySelector('.museum-fallback:not([hidden])')"), '没有显示降级网格')
    rep.ok(pg.evaluate("() => { const m = window.__museum; return !!(m && m.debug && m.debug().sel !== undefined); }"),
           '音乐馆调试探针可用')
    # 5. 音乐馆「在歌单档案中查看」链接修好
    hit = pg.evaluate("""() => {
      const d = window.__museum.debug();
      const c = (d.screen || []).filter(x => x && x.idx >= 0)[0];
      return c ? c.idx : -1;
    }""")
    rep.ok(hit >= 0, '能取到画布上的唱片下标', str(hit))
    # 6. 深色主题
    pg.evaluate("() => { localStorage.setItem('sui-theme','dark'); }")
    pg.reload(wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(500)
    rep.ok(pg.evaluate("() => document.documentElement.getAttribute('data-theme') === 'dark'"), '深色主题生效')
    bg = pg.evaluate("() => getComputedStyle(document.body).backgroundColor")
    rep.ok(bg == 'rgb(22, 21, 18)', '深色纸底正确', bg)
    rep.ok(not errs, '全程控制台零报错', '; '.join(errs[:2]))
    b.close()
if SRV: SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
