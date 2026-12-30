"""Exercise real links, recording filters and archive round-trips on both layouts."""
import json
from playwright.sync_api import sync_playwright
import sitelib


def check(page, url, width):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda r: r.abort())
    page.set_default_timeout(5500)

    def go(route):
        page.goto(url + '#/' + route, wait_until='domcontentloaded')
        page.wait_for_timeout(550)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route

    def click(selector):
        page.locator(selector).first.click()
        page.wait_for_timeout(550)

    go('songs')
    click('.sr-song')
    assert '#/song/' in page.url
    click('.brand')
    click('#yearRadio')
    click('#queueToggle')
    assert page.locator('#deckQueue [data-index]').count() == page.evaluate('SUIQueue.size()')
    click('#deckQueue [data-index="1"]')
    assert page.evaluate('SUIQueue.index()') == 1
    assert page.locator('#queueToggle').get_attribute('aria-expanded') == 'false'
    assert page.evaluate('''() => SUIQueue.size() > 0 && SUIQueue.size() <= 12 &&
      SUIQueue.items().every(s => s.bili.length === 1 &&
        s.bili[0].live.startsWith(document.querySelector('.time-radio select').value))''')
    click('#playerClose')
    click('#homeNews .sr-date')
    click('#liveTicket')
    with page.expect_download() as ticket:
        click('#cardDl')
    assert ticket.value.suggested_filename.startswith('sui-live-')
    page.keyboard.press('Escape')
    assert page.locator('[data-track-share]').count()
    go('live/2025-10-23')
    row = page.locator('#liveTable tbody tr').nth(2)
    anchor = row.get_attribute('data-anchor')
    row.locator('[data-track-share]').click()
    page.wait_for_function("async a => (await navigator.clipboard.readText()).includes(a)", arg=anchor)
    go(page.evaluate('navigator.clipboard.readText()').split('#/')[1])
    assert page.locator('.selected-take').get_attribute('data-anchor') == anchor
    click('[data-take]')
    assert '2025-10-23' in page.locator('#playerSongMeta').inner_text()
    go('insights')
    click('.heat-cell[data-on]')
    click('.day-preview + a')
    assert '#/live/' in page.url

    go('requests')
    if width < 640:
        click('.req-shortcuts [data-jump=popular]')
        assert 'at=popular' in page.url
    click('#songTable a.nm')
    assert '#/song/' in page.url
    click('#palInput')
    page.fill('#palInput', '孤独摇滚')
    page.wait_for_selector('.pal-item:has-text("星座になれたら")')
    click('[data-recorded]')
    assert page.locator('.pal-row').count() == page.locator('[data-pal-play]').count() > 0
    page.fill('#palInput', '孤独摇棍')
    click('.pal-examples button')
    assert page.locator('.pal-item').count()
    page.fill('#palInput', '初恋')
    click('.pal-item:has-text("First Love")')
    assert 'First%20Love' in page.url
    go('songs?q=孤独摇滚&recorded=1')
    assert page.is_checked('#recordFilter')
    assert page.locator('#songTable tbody tr[data-song]').count() == 2
    click('[data-layout=records]')
    assert page.locator('#songTable.records tbody tr[data-song]').count() == 2
    click('#songTable .c-name a')
    click('#songBack')
    page.wait_for_selector('#songTable.records')
    assert page.is_checked('#recordFilter')
    assert page.input_value('#songSearch') == '孤独摇滚'
    click('[data-layout=list]')
    go('me')
    page.evaluate('''() => {
      SUIMe.toggle('First Love');
      SUIQueue.set(SUIDomain.songs().filter(s => s.bili?.length).slice(0,3), 1);
    }''')
    page.reload(wait_until='domcontentloaded')
    with page.expect_download() as download:
        click('#meExport')
    backup = download.value.path()
    data = json.loads(backup.read_text(encoding='utf8'))
    assert data['years'] and page.locator('.annual-log').is_visible()
    assert data['index'] == 1 and data['history'][0]['bv'] == data['tracks'][1]['bv']
    page.evaluate('localStorage.clear()')
    page.reload(wait_until='domcontentloaded')
    page.set_input_files('#meFile', backup)
    page.click('#restoreApply')
    page.wait_for_selector('#resumeQueue')
    assert page.evaluate('SUIMe.has("First Love")')
    assert page.evaluate('SUIMe.log().years') == data['years']
    click('#resumeQueue')
    assert page.evaluate('SUIQueue.index()') == 1
    assert data['tracks'][1]['bv'] in page.locator('#playerIframe').get_attribute('src')
    click('#clearListening')
    click('#confirmClearListening')
    assert page.evaluate('!Object.keys(SUIMe.log().years).length && !SUIMe.log().history.length && SUIMe.has("First Love")')
    assert not errors, errors
    print(width, 'OK')


if __name__ == '__main__':
    url, srv = sitelib.setup()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            for width in (390, 1366):
                page = browser.new_page(viewport=dict(width=width, height=850),
                                        permissions=['clipboard-read', 'clipboard-write'])
                check(page, url, width)
                page.close()
            browser.close()
    finally:
        srv.shutdown()
