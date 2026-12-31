"""Offline song header and wishlist smoke checks against the generated page."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

SITE = (Path(__file__).resolve().parents[1] / 'docs/index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in (1440, 390, 320):
        page = browser.new_page(viewport=dict(width=width, height=860), offline=True)
        page.goto(SITE + '#/song/First%20Love')
        wish = page.locator('#heroWish')
        expect(wish).to_have_accessible_name('加入想听清单 First Love')
        assert page.evaluate("!!document.querySelector('.pg-head').style.getPropertyValue('--sleeve')")
        wish.click()
        expect(wish).to_have_attribute('aria-pressed', 'true')
        wish.click()
        page.locator('.wish-undo button').click()
        expect(wish).to_have_attribute('aria-pressed', 'true')
        page.reload()
        expect(wish).to_have_accessible_name('从想听清单移除 First Love')
        for query in ('s.find(a => !a.art)', 's.sort((a,b)=>b.name.length-a.name.length)[0]'):
            name = page.evaluate('()=>{const s=SUIDomain.songs().slice();return ' + query + '.name}')
            page.evaluate("n=>location.hash='#/song/'+encodeURIComponent(n)", name)
            expect(page.locator('.track-title')).to_have_text(name)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.locator('#heroPlay,#heroSearch').first.bounding_box()['x'] < width / 4
        print(width, 'offline header, wishlist, undo, restore OK')
        page.close()
    browser.close()
