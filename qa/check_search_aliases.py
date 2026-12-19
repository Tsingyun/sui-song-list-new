"""跨语言搜索及页面滚动后的顶栏定位。"""
from playwright.sync_api import sync_playwright
import sitelib

url, server = sitelib.setup()
cases = [
    ('初恋', 'First Love'),
    ('初恋', '初恋'),
    ('宇多田光 初恋', 'First Love'),
    ('初戀Utada', 'First Love'),
    ('宇多田ひかる ＦＩＲＳＴＬＯＶＥ', 'First Love'),
    ('First Lvoe', 'First Love'),
    ('霉霉 爱情故事', 'Love Story'),
    ('米津玄师柠檬', 'Lemon'),
    ('数码宝贝', 'Butter-Fly'),
]
with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in [390, 820, 1280]:
        page = browser.new_page(viewport=dict(width=width, height=844), reduced_motion='reduce')
        page.route('https://**/*', lambda r: r.abort())
        sitelib.goto(page, url + '#/songs')
        page.evaluate("window.scrollTo({top: 1100, behavior: 'instant'})")
        page.wait_for_timeout(250)
        start = page.evaluate('scrollY')
        assert start > 500
        field = page.locator('#globalSearch input')
        field.click()
        field.fill('初恋')
        page.locator('#palResults strong', has_text='First Love').first.wait_for(timeout=4000)
        panel = page.locator('#palResults').bounding_box()
        assert panel['y'] >= 0 and panel['y'] + panel['height'] <= 844, panel
        assert page.evaluate('scrollY') == start
        for query, target in cases:
            results = page.evaluate("""q => [
                SUIPalette.search(q).songs.map(x => x.s.name),
                SUIDomain.querySongs({q}).map(s => s.name)
            ]""", query)
            assert all(target in hits for hits in results), (query, results)
        page.keyboard.press('Escape')
        assert not page.locator('#palResults').is_visible()
        assert page.evaluate('scrollY') == start
        print(width, 'OK')
        page.close()
    browser.close()
if server:
    server.shutdown()
