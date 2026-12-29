"""Regression tests for listening, query combinations and personal keepsakes."""
from playwright.sync_api import sync_playwright
import sitelib


def check(page, url, width):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("https://**/*", lambda r: r.abort())
    page.set_default_timeout(6000)
    page.goto(url)
    page.wait_for_selector("#yearRadio", state="attached")
    checks = page.evaluate("""() => {
      const D = SUIDomain, query = q => D.querySongs({q});
      const all = (q,test) => query(q).length > 0 && query(q).every(test);
      return {
        artist: all('岁己唱过的周杰伦的歌',s => s.artist.includes('周杰伦')),
        alias: query('初恋').some(s => s.name === 'First Love'),
        year: all('2023年唱过的日语歌',s => s.lang === '日语' &&
          D.dates()[s.name].some(d => d.startsWith('2023-'))),
        long: all('很久没唱的中文歌',s => s.lang === '中文' && D.daysSince(s.last) >= 180),
        recording: all('只唱过一次而且有录播的歌',s => s.count === 1 && s.bili?.length),
        night: all('适合晚上听的歌',s => s.tags.some(t => ['抒情','民谣','爵士'].includes(t))),
        titles: D.songs().every(s => D.songMatcher(s.name)(s) > 0)
      };
    }""")
    assert all(checks.values()), checks
    page.click("#yearRadio")
    iframe = page.query_selector("#playerIframe")
    src = iframe.get_attribute("src")
    page.click("#playerMaximize")
    if width > 900:
        screen = iframe.bounding_box()
        assert screen["width"] <= 576 and screen["height"] <= 324
        page.click("#deckWide")
        assert iframe.bounding_box()["width"] > screen["width"]
        page.click("#deckStandard")
    page.click("#queueToggle")
    page.wait_for_selector(".maximized #deckQueue button")
    assert iframe.evaluate("e => e === document.querySelector('#playerIframe')")
    assert iframe.get_attribute("src") == src
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("Escape")
    assert page.get_attribute("#queueToggle", "aria-expanded") == "false"
    page.keyboard.press("Escape")
    page.wait_for_selector("#playerPanel:not(.maximized)")
    page.click("#playerClose")
    page.click("[data-nav=requests]")
    page.locator("button[data-aud]").first.click()
    year = page.select_option("#fanPeriod", index=1)[0]
    assert year in page.inner_text("#fanStats")
    page.click("#fanTicket")
    with page.expect_download() as ticket:
        page.click("#cardDl")
    assert ticket.value.suggested_filename == f"sui-requests-{year}.png"
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    page.goto(url + "#/song/First%20Love")
    if width > 900:
        page.click("#heroPlay")
        page.click("#playerMaximize")
        old = page.get_attribute("#deckSource", "href")
        page.locator("#takeList button").nth(1).click()
        assert page.get_attribute("#deckSource", "href") != old
        assert page.get_attribute("#deckSource", "href").split("/")[-1] in iframe.get_attribute("src")
        page.click("#deckWish")
        assert page.get_attribute("#deckWish", "aria-pressed") == "true"
        page.click("#deckWish")
        page.click("#playerClose")
    page.click("#heroCard")
    with page.expect_download() as poster:
        page.click("#cardDl")
    assert poster.value.path().stat().st_size > 10000
    assert not errors, errors
    print(width, "OK")


if __name__ == '__main__':
    url, srv = sitelib.setup()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            for width in (320, 390, 1366):
                page = browser.new_page(viewport=dict(width=width, height=850),
                                        is_mobile=width < 600, has_touch=width < 600,
                                        reduced_motion='reduce' if width == 320 else 'no-preference')
                check(page, url, width)
                page.close()
            browser.close()
    finally:
        srv.shutdown()
