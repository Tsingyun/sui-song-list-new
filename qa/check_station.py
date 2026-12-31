"""Offline station artwork, share round-trip, wish buttons and shuffle."""
from playwright.sync_api import sync_playwright
import sitelib


def test_station(browser, url, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 880},
                              permissions=['clipboard-read','clipboard-write'])
    page = ctx.new_page()
    page.set_default_timeout(4000)
    page.route('https://**/*', lambda route: route.abort())
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url+'?unrelated=1#/radio')
    images = set()
    for i in range(5):
        page.click(f'[data-station="{i}"]')
        img = page.locator('.air-print img')
        img.evaluate('img=>img.decode()')
        images.add(img.get_attribute('src'))
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert len(images)==5
    page.click('[data-station="2"]')
    page.select_option('[data-filter=lang]', '日语')
    page.check('#airRecorded')
    page.click('#airShare')
    link = page.evaluate('navigator.clipboard.readText()')
    assert 'unrelated' not in link and 'recorded=1' in link
    titles = page.locator('.air-row strong').all_text_contents()
    page.goto('about:blank')
    page.goto(link)
    page.wait_for_selector('.air-row')
    assert page.locator('.air-row strong').all_text_contents()==titles
    wish = page.locator('.air-row [data-wish]').first
    wish.click()
    assert wish.get_attribute('aria-pressed')=='true'
    wish.click()
    page.click('.wish-undo button')
    assert wish.get_attribute('aria-pressed')=='true'
    page.click('#airShuffle')
    queue = 'SUIQueue.items().map(s=>s.name)'
    first = page.evaluate(queue)
    page.click('#airShuffle')
    second = page.evaluate(queue)
    assert first[0]!=second[0] and sorted(first)==sorted(second)
    assert set(titles)<=set(first) and len(first)==len(set(first))
    assert page.locator('.air-row strong').all_text_contents()==titles
    assert not errors, errors
    ctx.close()
    print(width,'OK')


if __name__=='__main__':
    server,url=sitelib.serve()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            for w in (1440,820,390,320):
                test_station(browser,url,w)
    finally:
        server.shutdown()
