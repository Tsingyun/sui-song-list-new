# -*- coding: utf-8 -*-
"""全路由冒烟 + 截图 + 控制台零报错 + 横向零溢出。

用法：
    py -3.10 -X utf8 qa/smoke.py            # 全部视口
    py -3.10 -X utf8 qa/smoke.py desktop    # 只跑某个视口
    py -3.10 -X utf8 qa/smoke.py --tag s1   # 截图落到 _shots/s1/

检查项（每路由 × 每视口）：
  1. 无 pageerror、无 console.error
  2. #view 已渲染出内容
  3. 文档无横向溢出（scrollWidth <= innerWidth + 1）
  4. 页面标题非空
  5. 截图落盘，供人工比对
"""
import os
import sys
import re
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

TAG = 'baseline'
only = None
for i, a in enumerate(sys.argv[1:], 1):
    if a == '--tag' and i + 1 < len(sys.argv):
        TAG = sys.argv[i + 1]
    elif a in sitelib.VIEWPORTS:
        only = a

SHOT_DIR = os.path.join(sitelib.ROOT, '_shots', TAG)
os.makedirs(SHOT_DIR, exist_ok=True)

URL, SRV = sitelib.setup()
rep = sitelib.Report('全路由冒烟（tag=%s）' % TAG)

scripts = Path(sitelib.ROOT)/'scripts/sitegen/assets/js'
registered = {name for file in scripts.glob('*.js')
              for name in re.findall(r'''\bC\.registerView\(\s*['"]([a-z-]+)['"]''', file.read_text('utf8'))}
rep.ok(registered == {name for name,_ in sitelib.ROUTES}, '路由与冒烟用例一致', str(sorted(registered)))
names = [only] if only else list(sitelib.VIEWPORTS)
with sync_playwright() as p:
    browser = p.chromium.launch(args=sitelib.GL_ARGS)
    for vp in names:
        ctx = browser.new_context(viewport=sitelib.VIEWPORTS[vp],
                                  device_scale_factor=2 if vp == 'mobile' else 1)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)[:160]))
        page.on('console', lambda m: errs.append('console.error: ' + m.text[:160])
                if m.type == 'error' else None)
        for name, frag in sitelib.ROUTES:
            errs.clear()
            try:
                sitelib.goto(page, URL + frag)
                page.wait_for_timeout(1200 if name in ('museum', 'home') else 400)
                info = page.evaluate("""() => ({
                  kids: document.getElementById('view').children.length,
                  sw: document.documentElement.scrollWidth,
                  iw: window.innerWidth,
                  title: document.title,
                  body: document.body.innerText.length
                })""")
                rep.ok(not errs, '%s/%s 控制台零报错' % (vp, name),
                       '; '.join(errs[:2]) if errs else '')
                rep.ok(info['kids'] > 0 and info['body'] > 20,
                       '%s/%s 已渲染' % (vp, name), 'kids=%s 字数=%s' % (info['kids'], info['body']))
                rep.ok(info['sw'] <= info['iw'] + 1,
                       '%s/%s 无横向溢出' % (vp, name),
                       'scrollWidth=%s innerWidth=%s' % (info['sw'], info['iw']))
                rep.ok(bool(info['title']), '%s/%s 有标题' % (vp, name), info['title'])
                page.screenshot(path=os.path.join(SHOT_DIR, '%s-%s.png' % (vp, name)),
                                full_page=False)
            except Exception as e:                          # noqa: BLE001
                rep.ok(False, '%s/%s 加载' % (vp, name), str(e)[:180])
        ctx.close()
    browser.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
