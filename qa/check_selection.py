"""Regression for version comparison and editing a live queue."""
from playwright.sync_api import sync_playwright
import sitelib


def check(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**/*", lambda r: r.abort())
    page.set_default_timeout(6000)
    page.goto(url + "#/song/First%20Love")
    page.click('[data-year="2022"]')
    assert all("2022" in date for date in page.locator(".take-picks time").all_text_contents())
    page.click('[data-year="全部"]')
    page.locator("[data-pick]").filter(has_text="最早").click()
    src = lambda: page.get_attribute("#playerIframe", "src")
    initial = src()
    assert "2022" in page.text_content("#playerSongMeta")
    page.click("#foldVideo")
    page.click('[data-add-clip="0"]')
    page.click('[data-add-clip="1"]')
    page.click("#queueToggle")
    assert "2022" in page.inner_text('#deckQueue [data-index="0"]')
    page.focus('#deckQueue [data-index="0"]')
    page.keyboard.press("End")
    assert page.evaluate("document.activeElement.dataset.index") == "2"
    page.click('[data-edit="next"]')
    assert src() == initial
    assert page.evaluate("SUIMe.log().tracks[1].bv === SUIDomain.findSong('First Love').bili[1].bv")
    page.click("#playerNext")
    assert src() != initial
    page.click("#playerPrev")
    assert src() == initial
    page.click('[data-index="0"]')
    page.click("#foldVideo")
    assert src() == initial
    page.reload()
    page.wait_for_selector(".versions")
    page.evaluate("SUIMe.resume()")
    assert src() == initial
    page.click("#queueToggle")
    page.locator('[data-edit="remove"]').last.click()
    assert page.evaluate("SUIQueue.size()") == 2
    page.click("#playerNext")
    active = src()
    page.click('[data-edit="remove"]')
    assert src() == active and page.evaluate("SUIQueue.index()") == 0
    assert page.locator("#queueToggle").is_hidden()
    page.click("#playerClose")
    page.locator("[data-group-day]").first.click()
    assert page.evaluate("""() => {
      const day = document.querySelector('[data-group-day]').dataset.groupDay;
      return SUIQueue.size() > 0 && SUIQueue.items().every(s =>
        s.bili.every(c => !day || c.live === day));
    }""")
    assert not errors, errors
    print(page.viewport_size, "OK", flush=True)


if __name__ == "__main__":
    url, server = sitelib.setup()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for w, h in [(1366, 768), (1920, 1080)]:
                page = browser.new_page(viewport={"width": w, "height": h})
                check(page, url)
                page.close()
            browser.close()
    finally:
        server.shutdown()
