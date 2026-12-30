"""Phase 4. Offline browser acceptance of search scopes, playback and keyboard paths."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
import sitelib


def check(browser, url, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce',
                            is_mobile=width < 500, has_touch=width < 500)
    page.set_default_timeout(5000)
    page.route('https://**/*', lambda route: route.abort())
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def visit(route, selector):
        page.goto(url + '#' + route, wait_until='domcontentloaded')
        page.wait_for_selector(selector)
        page.wait_for_timeout(360)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route

    def shot(label):
        if len(sys.argv) > 1:
            page.screenshot(path=Path(sys.argv[1]) / f'after-{label}-{width}.png')

    visit('/songs?q=2024年有录播的日语歌', '#clipYear')
    counts = page.evaluate("""() => {
      const D = SUIDomain, q = '2024年有录播的日语歌', once = '2024年只唱过一次';
      const similar = '类似 First Love';
      const top = D.querySongs({q:similar})[0];
      const ordered = D.querySongs({q:similar,sort:'count-desc'});
      if (top !== SUIPalette.search(similar).songs[0].s ||
          ordered.some((s,i)=>i && ordered[i-1].count < s.count)) throw Error('ranking');
      return [{q},{q,clipYear:true},{q:once},{q:once,dayYear:true}].map(x=>D.querySongs(x).length);
    }""")
    print(width, counts, flush=True)
    assert counts == [134, 100, 89, 344]
    page.check('#clipYear')
    for lang in ['中文', '日语']:
        page.fill('#songSearch', '2024年有录播的' + lang + '歌')
        page.wait_for_timeout(350)
        assert page.is_checked('#clipYear')
    assert 'clipYear=1' in page.url
    page.reload(wait_until='domcontentloaded')
    page.wait_for_selector('#clipYear:checked')
    assert '100 首' in page.inner_text('#songMeta')
    assert page.get_by_role('checkbox', name='只看当年录播').is_checked()
    assert page.locator('#songTable .take-date').first.inner_text().startswith('录播 2024-')
    page.locator('#songPager [data-p="2"]').first.click()
    assert 'page=2' in page.url and page.is_checked('#clipYear')
    page.locator('#songTable .row-play').nth(1).click()
    assert page.evaluate("""() => SUICore.currentTake().clip.live.startsWith('2024-') &&
        SUIQueue.size() === 50 && SUIQueue.items().every(s=>s.bili.every(c=>c.live.startsWith('2024-')))""")
    page.reload(wait_until='domcontentloaded')
    visit('/songs?q=2024年只唱过一次', '#dayYear')
    page.check('#dayYear')
    assert '344 首' in page.inner_text('#songMeta')
    shot('days')
    visit('/songs?q=类似 First Love', '#songSort')
    assert page.input_value('#songSort') == ''
    page.select_option('#songSort','count-desc')
    assert 'sort=count-desc' in page.url
    page.reload(wait_until='domcontentloaded')
    assert page.input_value('#songSort') == 'count-desc'
    visit('/songs?q=2024年有录播的日语歌&lang=中文', '#relaxFilters')
    page.get_by_text('不限语言',exact=True).click()
    page.wait_for_function("document.querySelector('#songMeta')?.textContent.includes('134 首')")
    visit('/songs?q=2099年有录播的日语歌', '#relaxFilters')
    page.get_by_text('去掉“2099年”', exact=True).click()
    page.wait_for_function("document.querySelector('#songSearch')?.value === '有录播的日语歌'")
    visit('/insights?tab=calendar','#showMonth')
    page.get_by_role('combobox', name='演出月份').select_option('2024-06')
    page.focus('#showMonth')
    page.keyboard.press('Tab')
    assert page.evaluate("document.activeElement.id === 'findDay'")
    page.keyboard.press('Enter')
    page.wait_for_selector('[data-g=days]')
    assert page.get_by_role('link', name='2024.06.20').count() == 1
    assert page.evaluate("""() => document.activeElement.matches('input') &&
        document.querySelectorAll('[data-g=days] a').length ===
        SUIDomain.dayList().filter(d=>d.startsWith('2024-06')).length""")
    page.wait_for_timeout(180)
    shot('month')
    dates = page.locator('[data-g=days] a').evaluate_all('list=>list.map(a=>a.hash)')
    assert dates == sorted(dates)
    page.keyboard.press('Escape')
    assert page.evaluate("SUIPalette.snapshot().scope === 'all'")
    assert page.evaluate("document.activeElement.id === 'findDay'")
    page.keyboard.press('Enter')
    page.keyboard.type('2024-06-20')
    page.keyboard.press('ArrowDown')
    assert page.evaluate("document.activeElement.hash === '#/live/2024-06-20'")
    page.keyboard.press('Enter')
    page.wait_for_url('**#/live/2024-06-20',wait_until='domcontentloaded')
    visit('/', '#stageBlindbox')
    visit('/?intro=1', '#introLink')
    page.press('#introLink','Enter')
    assert page.evaluate("document.activeElement.innerText === '第一次听岁己'")
    page.wait_for_timeout(350)
    if width < 500:
        assert not page.is_visible('#backTop')
    assert page.locator('#homeSets article').first.locator('li a').count() >= 2
    visit('/about?at=colophon','#ab-colophon')
    assert '全部源码、数据及资源' not in page.inner_text('#ab-colophon')
    assert '1175' not in page.locator('meta[name=description]').get_attribute('content')
    assert not errors, errors
    page.close()
    print(width, 'OK', flush=True)


if __name__ == '__main__':
    server, url = sitelib.serve()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for size in [(320,700), (390,844), (1280,850)]:
                check(browser, url, *size)
            browser.close()
    finally:
        server.shutdown()
