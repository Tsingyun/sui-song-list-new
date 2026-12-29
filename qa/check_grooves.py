"""Cover navigation, exact-year recordings and history in the gallery."""
import sitelib
from playwright.sync_api import sync_playwright


def check(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**/*", lambda route: route.abort())
    page.set_default_timeout(5500)
    page.goto(url + "#/songs")
    page.click(".groove-link")
    page.wait_for_selector("#grooveRack")
    page.wait_for_timeout(550)
    title = page.locator("#grooveInfo h2 a")
    first = title.inner_text()
    page.click('#grooveRack [data-offset="1"]')
    assert title.inner_text() != first
    page.keyboard.press("ArrowLeft")
    assert title.inner_text() == first
    page.click('[data-era="2022"]')
    page.check("#grooveRecorded")
    assert page.evaluate("document.querySelector('#grooveSeek').max > 0")
    page.click("#groovePlay")
    assert page.evaluate("""SUIQueue.size()>0 && SUIQueue.items().every(s =>
        s.bili.every(clip => clip.live.startsWith('2022-')))""")
    page.click("#playerClose")
    page.uncheck("#grooveRecorded")
    page.select_option("#grooveMonth", index=1)
    assert page.locator("#grooveMonth").input_value() in page.locator(".groove-date span").inner_text()
    page.focus("#grooveSeek")
    page.keyboard.press("End")
    assert page.evaluate("document.querySelector('#grooveSeek').value === document.querySelector('#grooveSeek').max")
    page.click('[data-step="1"]')
    assert page.input_value("#grooveSeek") == "1"
    page.click("#grooveRandom")
    page.wait_for_timeout(500)
    song, address = title.inner_text(), page.url
    page.click('#grooveRack [data-offset="0"]')
    page.wait_for_selector("#songBack")
    page.wait_for_timeout(550)
    page.click("#songBack")
    page.wait_for_selector("#grooveRack")
    page.wait_for_timeout(550)
    assert page.url == address and title.inner_text() == song
    page.reload()
    assert title.inner_text() == song
    page.locator("#grooveLinks a").first.click()
    page.wait_for_function("s => document.querySelector('#grooveInfo h2 a')?.innerText !== s", arg=song)
    page.go_back()
    page.wait_for_function("s => document.querySelector('#grooveInfo h2 a')?.innerText === s", arg=song)
    assert not errors, errors
    print(page.viewport_size, "OK", flush=True)


if __name__ == "__main__":
    url, srv = sitelib.setup()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for w, h in [(1366, 768), (390, 844), (1920, 1080)]:
                p = browser.new_page(viewport=dict(width=w, height=h), has_touch=w < 600,
                                     reduced_motion="reduce" if w == 1920 else "no-preference")
                check(p, url)
                p.close()
            browser.close()
    finally:
        srv.shutdown()
