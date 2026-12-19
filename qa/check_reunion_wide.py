# -*- coding: utf-8 -*-
"""歌曲长页、重逢时间轴的版心以及完整歌单交互。"""
from playwright.sync_api import sync_playwright
import sitelib

URL, server = sitelib.setup()
with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (320, 390, 768, 1024, 1440, 2560):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        page.set_default_timeout(6000)
        page.route('https://**/*', lambda route: route.abort())
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        sitelib.goto(page, URL + '#/songs')
        assert page.locator('.stage-row').count() > 0
        assert page.locator('#siteNav a').all_text_contents()[:4] == ['首页', '歌曲', '点歌', '洞察']
        assert not page.locator('#siteNav [data-nav=artists], #siteNav [data-nav=languages], #siteNav [data-nav=frequent]').count()
        assert page.evaluate("siteNav.scrollWidth <= siteNav.clientWidth + 1")
        assert page.locator('.song-chapter').evaluate_all('(els) => els.map(el => el.dataset.anchor)') == ['recent', 'reunion', 'hits', 'list']
        assert page.evaluate("document.querySelector('.book-links').getBoundingClientRect().top >= 0")
        last_y = -1
        assert page.evaluate("""() => [...document.querySelectorAll('.stage-row')].every(row =>
          row.querySelector('.sr-date i').getBoundingClientRect().right <
          row.querySelector('.sr-songs').getBoundingClientRect().left)""")
        for i, selector in enumerate(('.stage-row', '.reunion-row', '.hit-row', '#songTable')):
            page.locator(selector).first.scroll_into_view_if_needed()
            page.wait_for_selector(selector)
            y = page.evaluate('scrollY')
            assert y > last_y and page.url.endswith('#/songs')
            last_y = y
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if i == 1:
                assert page.evaluate("""() => {
                  const rect = sel => document.querySelector(sel).getBoundingClientRect();
                  const panel = rect('.reunion-best');
                  return Math.abs(panel.right - rect('.song-chapter').right) < 1 &&
                    ['.rb-name', '.rb-track', '.rb-gap', '.rb-days'].every(sel =>
                      rect(sel).left >= panel.left && rect(sel).right <= panel.right);
                }""")
            if i == 2:
                assert page.locator('.hit-row').count() == 10
        page.locator('#songPager button[data-p="2"]').first.click()
        assert 'page=2' in page.url
        assert page.locator('#songTable').bounding_box()['y'] < 200
        page.locator('.song-filters summary').click()
        page.locator('[data-quick="once"]').click()
        assert 'quick=once' in page.url and 'page=2' not in page.url
        page.locator('[data-quick="all"]').click()
        page.select_option('#artistFilter', 'ChiliChill')
        assert page.locator('#songScopeName').inner_text() == 'ChiliChill'
        page.locator('#songScopeClear').click()
        assert page.locator('#artistFilter').input_value() == ''
        page.locator('#songSort').select_option('name-desc')
        assert page.locator('#songTable th[data-sort="name"]').get_attribute('aria-sort') == 'descending'
        page.fill('#songSearch', '十年')
        page.wait_for_function("location.hash.includes('q=')")
        page.reload(wait_until='domcontentloaded')
        assert page.locator('#songSearch').input_value() == '十年'
        assert page.locator('#songTable tbody tr[data-song="十年"]').count()
        sitelib.goto(page, URL + '#/songs?artist=ChiliChill')
        assert page.locator('#songScopeName').inner_text() == 'ChiliChill'
        assert not errors, errors
        print(width, 'OK')
        page.close()
    browser.close()
if server:
    server.shutdown()
