"""验证浏览器实际创建的转场、列表返回位置、连续导航和减弱动效。"""
from playwright.sync_api import sync_playwright
import sitelib

url, server = sitelib.setup()
with sync_playwright() as p:
    browser = p.chromium.launch()
    for width, mode in [(390, 'native'), (1366, 'native'), (390, 'reduced'), (1366, 'fallback')]:
        page = browser.new_page(viewport=dict(width=width, height=850),
                                reduced_motion='reduce' if mode == 'reduced' else 'no-preference')
        page.set_default_timeout(6000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://**/*', lambda r: r.abort())
        if mode == 'fallback':
            page.add_init_script('document.startViewTransition = undefined')
        page.add_init_script("""
          window.transitions = [];
          if (document.startViewTransition) {
            const run = document.startViewTransition.bind(document);
            document.startViewTransition = fn => {
              const vt = run(fn);
              vt.ready.then(() => transitions.push({
                kind: document.documentElement.dataset.motion,
                layers: document.getAnimations().map(a => a.effect.pseudoElement),
                slides: document.getAnimations().map(a => a.animationName).filter(n => n?.startsWith('page-slide-')),
                fades: document.getAnimations()
                  .filter(a => ['archive-in','archive-out'].includes(a.animationName || ''))
                  .map(a => [a.effect.pseudoElement, a.effect.getTiming().duration, a.effect.getTiming().delay])
              }), () => {});
              return vt;
            };
          }
        """)

        def settle(route):
            page.wait_for_function("""name => window.SUICore?.currentRoute()?.name === name &&
                !document.documentElement.dataset.motion""", arg=route)
            if mode == 'fallback':
                page.wait_for_timeout(400)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.locator('[data-share]').count() == 0

        page.goto(url + '#/', wait_until='domcontentloaded')
        page.click('[data-nav=songs]')
        settle('songs')
        page.click('.song-filters summary')
        page.click('[data-quick=once]')
        page.click('#langChips [data-lang="日语"]')
        page.select_option('#songSort', 'count-asc')
        page.wait_for_timeout(360)
        row = page.locator('#songTable tr[data-song]:has(.track-art)').nth(1)
        row.evaluate("e => e.scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_timeout(480)
        pos = page.evaluate('scrollY')
        song = row.get_attribute('data-song')
        row.locator('.nm').click()
        settle('song')
        assert page.evaluate('scrollY') == 0
        page.go_back()
        settle('songs')
        assert abs(page.evaluate('scrollY') - pos) <= 2
        assert row.get_attribute('data-song') == song
        assert page.locator('.song-filters').evaluate('e=>e.open')
        assert page.evaluate("""[...document.querySelectorAll('#songTable tbody tr')].every(
            row => getComputedStyle(row).opacity === '1')""")
        if mode == 'native':
            phases = page.evaluate('transitions')
            assert [t['kind'] for t in phases] == ['right', 'expand', 'contract'], phases
            assert set(phases[0]['slides']) == {'page-slide-in', 'page-slide-out'}, phases[0]
            for phase in phases[1:]:
                assert not any('sleeve' in (layer or '') for layer in phase['layers']), phase
                assert {f[0] for f in phase['fades']} == {
                    f'::view-transition-{side}({layer})'
                    for side in ('new', 'old') for layer in ('root', 'record', 'track')
                }, phase
                assert {f[1] for f in phase['fades']} == {425}, phase
                assert {f[2] for f in phase['fades']} == {0}, phase
                for name in ['record', 'track']:
                    assert '::view-transition-group(' + name + ')' in phase['layers'], phase
        else:
            assert not page.evaluate('transitions.length')
        page.go_forward()
        settle('song')
        page.click('#songBack')
        settle('songs')
        assert abs(page.evaluate('scrollY') - pos) <= 2
        page.fill('#palInput', '初恋')
        page.locator('.pal-item').filter(has_text='First Love').first.click()
        settle('song')
        assert 'First Love' in page.title()
        page.click('#albZoom')
        page.wait_for_selector('.overlay')
        page.keyboard.press('Escape')
        page.wait_for_selector('.overlay', state='detached')
        # Search goes back to the same filtered, expanded and scrolled result set.
        page.goto(url + '#/requests', wait_until='domcontentloaded')
        settle('requests')
        page.evaluate("scrollTo({top: 820, behavior: 'instant'})")
        page.fill('#palInput', 'a')
        page.locator('#palResults [data-recorded]').click()
        page.locator('#palResults [data-more]').click()
        panel = page.locator('#palResults')
        hits = panel.locator('.pal-item')
        count = hits.count()
        result = hits.nth(18)
        result.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        page.wait_for_timeout(300)
        top = panel.evaluate('el => el.scrollTop')
        assert top > 0
        href = result.get_attribute('href')
        result.click()
        settle('song')
        assert page.url.endswith(href)
        saved = page.evaluate('history.state.songOrigin')
        assert abs(saved['search']['scrollTop'] - top) <= 2
        page.click('#songBack')
        settle('requests')
        assert panel.is_visible()
        assert page.input_value('#palInput') == 'a'
        assert panel.locator('[data-recorded]').get_attribute('aria-pressed') == 'true'
        assert panel.locator('[data-pal-scope=songs]').get_attribute('aria-pressed') == 'true'
        assert hits.count() == count
        assert abs(panel.evaluate('el => el.scrollTop') - top) <= 2
        assert abs(page.evaluate('scrollY') - saved['y']) <= 2
        if mode == 'native':
            search_phases = page.evaluate('transitions.slice(-2)')
            assert [t['kind'] for t in search_phases] == ['expand', 'contract'], search_phases
            for phase, side in zip(search_phases, ('old', 'new')):
                assert f'::view-transition-{side}(search-panel)' in phase['layers'], phase
                assert '::view-transition-group(record)' in phase['layers'], phase
        result.click()
        settle('song')
        page.go_back()
        settle('requests')
        assert panel.is_visible()
        page.go_forward()
        settle('song')
        assert page.url.endswith(href) and not panel.is_visible()

        page.evaluate("""['songs','about','requests','me','insights','songs'].forEach(
            (name, i) => setTimeout(() => location.hash = '#/' + name, i * 40))""")
        page.wait_for_timeout(900)
        settle('songs')
        # Verify the next chapter transition still works after rapid input.
        assert page.locator('[data-nav=songs]').evaluate("el => el.classList.contains('active')")
        for target in ('requests', 'insights', 'me', 'songs'):
            page.click(f'[data-nav={target}]')
            settle(target)
            figure = page.locator('.chapter-figure').bounding_box()
            assert abs(figure['height'] - figure['width']) < 1
            if mode == 'native':
                layers = page.evaluate('transitions.at(-1)?.layers || []')
                for layer in ('platter', 'soloist', 'headline', 'notes'):
                    assert f'::view-transition-group({layer})' in layers, layers
        expected = page.evaluate("""() => {
            const rows = document.querySelectorAll('.hit-row');
            for (const row of [...rows].slice(0,3)) row.click();
            return rows[2].hash;
        }""")
        settle('song')
        assert page.evaluate('location.hash') == expected
        assert not errors, errors
        print(width, mode, 'OK', flush=True)
        page.close()
    browser.close()
if server:
    server.shutdown()
