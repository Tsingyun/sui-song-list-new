"""Check tape fidelity, isolation, backups and interruptible deck motion."""
import json

from playwright.sync_api import sync_playwright
import sitelib


def check(browser, url, width, height, reduced):
    context = browser.new_context(viewport=dict(width=width, height=height),
                                  reduced_motion="reduce" if reduced else "no-preference")
    context.route("https://**/*", lambda r: r.abort())
    context.set_default_timeout(6500)
    errors = []
    page, other = context.new_page(), context.new_page()
    for tab in [page, other]:
        tab.on("pageerror", lambda e: errors.append(str(e)))
        tab.goto(url + "#/me")
    page.bring_to_front()
    page.goto(url + "#/song/First%20Love")
    page.locator("[data-pick]").filter(has_text="最早").click()
    page.click('[data-add-clip="0"]')
    page.click('[data-add-clip="1"]')
    page.click("#queueToggle")
    page.click('[data-edit="next"]')
    tracks = page.evaluate("SUIMe.log().tracks.map(t => t.bv)")
    assert len(set(tracks)) == 3
    assert page.evaluate("""() => {
      const frame = document.querySelector('#playerIframe');
      const toggle = document.querySelector('#playerMaximize');
      for (let i=0; i<5; i++) toggle.click();
      return frame === document.querySelector('#playerIframe') &&
        toggle.getAttribute('aria-expanded') === 'true';
    }""")
    assert page.evaluate("playerPanel.getAnimations().some(a => a.constructor.name === 'Animation')") != reduced
    page.click(".save-tape")
    page.fill(".tape-editor input", "夏夜 <test>")
    page.click(".tape-editor button")
    page.click("#playerClose")
    other.wait_for_selector(".tape-play")
    other.evaluate("SUICore.openPlayer(SUIDomain.findSong('First Love'), 1)")
    page.goto(url + "#/me")
    page.reload()
    page.wait_for_selector(".tape-play")
    assert "夏夜 <test>" in page.inner_text(".tape-label b")
    page.click('[data-action="rename"]')
    page.fill(".tape-editor input", "夜航")
    page.click(".tape-editor button")
    page.wait_for_selector(".tape-label b:text-is('夜航')")
    page.click("#clearListening")
    page.click("#confirmClearListening")
    with page.expect_download() as download:
        page.click("#meExport")
    backup = download.value.path()
    data = json.loads(backup.read_text(encoding="utf8"))
    assert not data["tracks"] and [t["bv"] for t in data["tapes"][0]["tracks"]] == tracks
    page.click('[data-action="delete"]')
    page.click("[data-remove]")
    page.wait_for_selector(".tape-play", state="detached")
    page.set_input_files("#meFile", backup)
    page.click('#restoreApply')
    page.wait_for_selector(".tape-play")
    page.evaluate("s => SUIMe.restore(s)", data)
    assert page.locator(".tape-play").count() == 1
    if not page.locator('[data-at="1"]').is_visible():
        page.click('[data-action="show"]')
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click('[data-at="1"]')
    assert tracks[1] in page.get_attribute("#playerIframe", "src")
    assert page.evaluate("SUIQueue.items().map(s=>s.bili[0].bv)") == tracks
    assert not errors, errors
    print(width, "tapes OK", flush=True)
    context.close()


if __name__ == "__main__":
    base, server = sitelib.setup()
    try:
        with sync_playwright() as pw:
            chromium = pw.chromium.launch()
            check(chromium, base, 1600, 960, False)
            check(chromium, base, 390, 844, True)
            chromium.close()
    finally:
        server.shutdown()
