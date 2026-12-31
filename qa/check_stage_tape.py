"""Automatic stage transitions and offline radio-to-tape round trip."""
from playwright.sync_api import sync_playwright
import sitelib


def check(browser, url, width):
    p = browser.new_page(viewport=dict(width=width,height=860), timezone_id='Asia/Shanghai',
                         reduced_motion='reduce')
    p.route('https://**/*', lambda r: r.abort())
    p.set_default_timeout(5000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.clock.install(time='2026-12-31T16:59:30+08:00')
    p.goto(url + '#/')
    p.wait_for_selector('#homeStage[data-light=day]')
    p.clock.fast_forward(35000)
    p.wait_for_selector('#homeStage[data-light=sunset]')
    p.select_option('.stage-light select', 'night')
    p.reload()
    p.wait_for_selector('#homeStage[data-light=night]')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.goto(url + '#/radio')
    p.click('#airTape')
    p.fill('.tape-editor input','晚风')
    p.click('.tape-editor button')
    p.wait_for_selector('.tape-editor',state='detached')
    assert p.evaluate('SUIQueue.size()') == 0
    assert p.evaluate('SUIMe.log().tapes[0].tracks.length')>0
    p.goto(url + '#/me')
    p.wait_for_selector('.tape-print')
    before = p.inner_html('.tape-heads')
    tracks = p.evaluate('SUIMe.log().tapes[0].tracks.map(t=>t.bv)')
    p.click('button[data-action=rename]')
    p.fill('.tape-editor input','星夜归途')
    p.click('.tape-editor button')
    p.wait_for_selector('.tape-label b:text-is("星夜归途")')
    p.reload()
    assert p.inner_html('.tape-heads')==before
    p.click('.tape-play')
    assert tracks==p.evaluate('SUIQueue.items().map(s=>s.bili[0].bv)')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors, errors
    p.close()
    print(width,'OK')


if __name__ == '__main__':
    server, url = sitelib.serve()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for width in [1440,820,390,320]:
                check(browser, url, width)
    finally:
        server.shutdown()
