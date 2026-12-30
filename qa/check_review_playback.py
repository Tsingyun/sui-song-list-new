"""Check the actual annual queue and iframe, not just the presence of a link."""
import json
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright
import sitelib


def selected(page):
    src = page.get_attribute('#playerIframe', 'src')
    return parse_qs(urlsplit(src).query).get('bvid', [None])[0]


def verify_rows(page, url, year):
    page.goto(url + '#/review?y=' + year)
    page.wait_for_function("y => document.title.includes(y) && document.querySelector('#rvTable')", arg=year)
    rows = page.locator('#rvTable tbody tr')
    # Build the expected queue independently from the actual table order.
    songs = rows.evaluate_all("""rows => rows.map(row => {
        const s = SUIDomain.findSong(row.dataset.song);
        return {name:s.name, clips:(s.bili || []).map(c=>[c.bv,c.live || ''])};
    })""")
    queue = {}
    for song in songs:
        clips = [(bv, day) for bv, day in song['clips'] if day[:4] == year]
        if clips:
            queue[song['name']] = max(clips, key=lambda c: c[1])[0]
    for i, song in enumerate(songs):
        name = song['name']
        row = rows.nth(i)
        if name in queue:
            row.locator('[data-play]').evaluate('el=>el.click()')
            assert selected(page) == queue[name], (year, name, selected(page), queue[name])
            assert page.evaluate("""y=>SUIQueue.items().every(s =>
                s.bili.length && s.bili.every(c=>c.live?.startsWith(y+'-')))""", year)
            assert page.evaluate('SUIMe.log().tracks.map(t=>t.bv)') == list(queue.values())
            assert page.evaluate('SUIQueue.index()') == list(queue).index(name)
        else:
            before = page.evaluate('[SUIMe.backup(), playerIframe.src, SUIQueue.index()]')
            assert not row.locator('[data-play]').count(), (year, name, 'unexpected play')
            if song['clips']:
                row.locator('[data-other-year]').evaluate('el=>el.click()')
                assert page.locator('.rv-choices').is_visible()
                actual = page.locator('.rv-choices [data-version]').evaluate_all(
                    'rows=>rows.map(b=>b.dataset.version)')
                known = [bv for bv, day in song['clips'] if day]
                assert sorted(actual) == sorted(known), (year, name, actual)
                page.keyboard.press('Escape')
                page.wait_for_selector('.rv-choices', state='detached')
            assert before == page.evaluate('[SUIMe.backup(), playerIframe.src, SUIQueue.index()]')
    print(year, 'rows', len(songs), 'in-year', len(queue), 'no auto-play', len(songs)-len(queue), flush=True)


def open_page(browser, url, errors, **options):
    page = browser.new_page(reduced_motion='reduce', **options)
    page.set_default_timeout(6500)
    page.route('https://**/*', lambda route: route.abort())
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    return page


def verify_queue(browser, base, year, errors):
    page = open_page(browser, base + '#/review?y=' + year + '&at=top', errors)
    play = page.locator('#rvTable [data-play]')
    page.wait_for_selector('#rvTable tbody tr')
    if play.count() < 2:
        print(year, 'no multi-track queue available', flush=True)
        page.close()
        return
    play.first.click()
    expected = page.evaluate('SUIMe.log().tracks.map(t=>t.bv)')
    versions = page.evaluate('SUIQueue.items()[0].bili.map(c=>c.bv)')
    if len(versions) > 1:
        page.select_option('#playerClipSelect', index=len(versions)-1)
        expected[0] = versions[-1]
    assert selected(page) == expected[0]
    page.click('#queueToggle')
    if len(expected) > 2:
        page.locator('#deckQueue [data-edit=next]').first.click()
        expected[1], expected[2] = expected[2], expected[1]
    assert page.evaluate('SUIMe.log().tracks.map(t=>t.bv)') == expected
    page.click('#queueToggle')
    page.click('#playerNext')
    assert selected(page) == expected[1]
    page.click('#playerPrev')
    assert selected(page) == expected[0]
    page.click('#queueToggle')
    page.click('.save-tape')
    page.fill('.tape-editor input', year)
    page.click('.tape-editor button')
    page.click('#playerClose')
    page.goto(base + '#/me')
    page.reload()
    page.click('#resumeQueue')
    assert selected(page) == expected[0]
    assert page.evaluate('SUIQueue.items()[0].bili.map(c=>c.bv)') == versions
    page.click('#playerClose')
    with page.expect_download() as dl:
        page.click('#meExport')
    backup = dl.value.path()
    data = json.loads(backup.read_text(encoding='utf8'))
    assert all(t['reviewYear'] == year and t['fixed'] for t in data['tracks'])
    assert [t['bv'] for t in data['tapes'][0]['tracks']] == expected
    other = open_page(browser, base + '#/me', errors)
    other.set_input_files('#meFile', backup)
    other.click('#restoreApply')
    other.click('#resumeQueue')
    assert selected(other) == expected[0]
    assert other.evaluate('SUIMe.log().tracks.map(t=>t.bv)') == expected
    assert other.evaluate("""y=>SUIQueue.items().every(s =>
        s.bili.length && s.bili.every(c=>c.live?.startsWith(y+'-')))""", year)
    other.click('#playerClose')
    other.click('.tape-play')
    assert selected(other) == expected[0]
    assert other.evaluate('SUIQueue.items().map(s=>s.bili[0].bv)') == expected
    other.click('#playerNext')
    assert selected(other) == expected[1]
    other.close()
    page.close()
    print(year, 'switch, reorder, resume, tape, export/import OK', flush=True)


def verify_exit(browser, base, errors):
    page = open_page(browser, base + '#/review?y=2024&at=top', errors)
    page.click('#rvTable [data-play="虚拟"]')
    bv = selected(page)
    index = page.evaluate("bv=>SUIDomain.findSong('虚拟').bili.findIndex(c=>c.bv===bv)", bv)
    page.click('#playerClose')
    page.click('#rvTable [data-song="虚拟"] .col-name a')
    if index >= 3:
        page.click('.versions summary')
    page.click(f'.clip-item[data-clip="{index}"]')
    assert selected(page) == bv
    assert page.evaluate("""() => SUICore.currentTake().song.bili.length ===
        SUIDomain.findSong('虚拟').bili.length"""), 'song archive still restricted to review year'
    page.click('#playerClose')
    page.goto(base + '#/live/2024-12-25')
    page.click('#livePlayAll')
    assert page.evaluate("""SUIQueue.size() > 0 && SUIQueue.items().every(s=>
        s.bili.length === 1 && s.bili[0].live === '2024-12-25')""")
    page.close()
    print('song archive and live set OK', flush=True)


def verify_external(browser, base, errors):
    # The current top 30 all have at least one BV. Simulate a missing one
    # only in this browser context and abort the outgoing search.
    page = open_page(browser, base + '#/me', errors)
    page.evaluate("SUIDomain.findSong('虚拟').bili = []")
    page.context.route('https://search.bilibili.com/**', lambda route: route.abort())
    page.goto(base + '#/review?y=2024&at=top')
    row = page.locator('#rvTable [data-song="虚拟"]')
    before = page.evaluate('SUIMe.backup()')
    with page.expect_popup() as popup:
        row.locator('a.rv-other').click()
    popup.value.close()
    assert not row.locator('[data-play]').count()
    assert page.evaluate('SUIMe.backup()') == before and not selected(page)
    page.close()
    print('failed external search leaves history, counts and queue unchanged', flush=True)


def verify_choices(browser, base, errors):
    for width in (320, 390):
        page = open_page(browser, base + '#/review?y=2022&at=top', errors,
                         viewport=dict(width=width, height=780), is_mobile=True, has_touch=True)
        trigger = page.locator('#rvTable [data-other-year="暗号"]')
        page.wait_for_selector('#rvTable.in-view')
        assert not page.is_visible('#backTop')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        before = page.evaluate('SUIMe.backup()')
        trigger.tap()
        assert page.evaluate('SUIMe.backup()') == before and not selected(page)
        option = page.locator('.rv-choices [data-version]').filter(has_text='2023-01-07')
        bv = option.get_attribute('data-version')
        option.tap()
        assert selected(page) == bv and page.evaluate('SUIQueue.size()') == 1
        page.click('#playerClose')
        page.goto(base + '#/me')
        page.reload()
        page.click('#resumeQueue')
        assert selected(page) == bv and page.evaluate('SUIQueue.items()[0].bili.length') == 1
        page.click('#playerClose')
        page.goto(base + '#/review?y=2024')
        button = page.locator('[data-other-year="好想你"]')
        button.focus()
        page.keyboard.press('Enter')
        page.wait_for_selector('.rv-choices')
        assert not page.locator('.rv-choices [data-version]').count()
        assert page.locator('.rv-choices a').is_visible()
        page.keyboard.press('Escape')
        assert button.evaluate('b=>b===document.activeElement')
        page.close()
        print(width, 'touch, explicit replacement, undated, keyboard OK', flush=True)


if __name__ == '__main__':
    base, server = sitelib.setup()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            errors = []
            verify_exit(browser, base, errors)
            page = open_page(browser, base+'#/review?y=2024', errors)
            years = page.evaluate('SUIYear.years()')
            assert '2024' in years
            for y in sorted(years, key=lambda x: x != '2024'):
                verify_rows(page, base, y)
            page.close()
            verify_external(browser, base, errors)
            verify_choices(browser, base, errors)
            for y in years:
                verify_queue(browser, base, y, errors)
            assert not errors, errors
            browser.close()
    finally:
        if server:
            server.shutdown()
