"""Verify the guide dates match the queued versions and the chapter rail misses each button."""
from playwright.sync_api import sync_playwright
import sitelib


def check(browser, base, width):
    page = browser.new_page(viewport=dict(width=width,height=900),reduced_motion='reduce',
                            is_mobile=width<500,has_touch=width<500)
    page.set_default_timeout(4500)
    page.route('https://**/*', lambda route:route.abort())
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'#/?guide=1',wait_until='domcontentloaded')
    page.wait_for_selector('#homeSets.in-view')
    page.wait_for_timeout(400)
    article = page.locator('.listen-set').last
    assert 50 < article.bounding_box()['y'] < 180
    assert article.locator('.guide-note').count()==3
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for i in (1,0,2):
        row = article.locator('li').nth(i)
        dates = row.locator('.guide-note a').evaluate_all('list=>list.map(a=>a.hash.split("/").pop())')
        button = row.locator('button')
        assert button.evaluate("""e=>{
          const r=e.getBoundingClientRect();
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e
        }"""), (width,i)
        button.click()
        assert page.evaluate("""()=>SUIQueue.items().slice(SUIQueue.index(),SUIQueue.index()+2)
            .map(s=>s.bili[0].live)""")==dates
        assert page.evaluate("SUICore.currentTake().clip.live")==dates[0]
        page.evaluate('SUIQueue.next()')
        assert page.evaluate("SUICore.currentTake().clip.live")==dates[1]
    page.goto(base+'#/',wait_until='domcontentloaded')
    page.wait_for_selector('.guide-note',state='detached')
    page.locator('.guide-entry').click()
    page.wait_for_selector('.guide-note')
    page.wait_for_timeout(450)
    assert 45 < article.bounding_box()['y'] < 185, (width, article.bounding_box())
    assert not errors,errors
    page.close()
    print(width,'OK',flush=True)


if __name__=='__main__':
    server,base=sitelib.serve()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch()
            for width in (1280,1440,1025,820,390,320):
                check(b,base,width)
            b.close()
    finally:
        server.shutdown()
