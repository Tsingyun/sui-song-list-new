"""Headless room QA. Run python room/verify.py [--channel chrome] [--sizes 1440,390,3840].
Requires Python Playwright and a local Chromium browser. Never drives a personal profile.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread

from playwright.sync_api import sync_playwright, expect

DOCS = Path(__file__).resolve().parents[1] / 'docs'
GPU = """probe => {
    const canvas = probe ? document.createElement('canvas') : document.querySelector('#world');
    const gl = canvas.getContext('webgl2');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
        renderer:gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
        vendor:gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR),
        unmasked:!!ext, buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        dpr:devicePixelRatio
    }
}"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def launch(pw, args):
    candidates = ['chrome', 'msedge', 'chromium'] if args.channel == 'auto' else [args.channel]
    fallback = None
    for channel in candidates:
        browser = None
        try:
            flags = ['--enable-gpu', '--disable-background-timer-throttling']
            browser = pw.chromium.launch(channel=channel, args=flags, timeout=args.timeout)
            probe = browser.new_page()
            video = probe.evaluate(GPU, True)
            probe.close()
            print(channel, video, flush=True)
            if video:
                if not re.search('swiftshader|llvmpipe|warp|basic render|software', video['renderer'], re.I):
                    if fallback:
                        fallback[0].close()
                    return browser, channel
                if not fallback:
                    fallback = browser, channel
                    continue
        except Exception as exc:
            print(channel, str(exc)[:240], flush=True)
        if browser:
            browser.close()
    if fallback:
        return fallback
    if args.channel != 'auto':
        raise RuntimeError('WebGL2 unavailable')
    return pw.chromium.launch(timeout=args.timeout), 'playwright-default'


def measure(page, args):
    page.wait_for_function('Number.isFinite(window.room?.frames)')
    page.wait_for_timeout(args.settle)
    snapshot = '()=>[performance.now(),window.room.frames]'
    t0, f0 = page.evaluate(snapshot)
    page.wait_for_timeout(args.sample)
    t1, f1 = page.evaluate(snapshot)
    return dict(frames=f1-f0, milliseconds=round(t1-t0), fps=round((f1-f0)*1000/(t1-t0),2),
                quality=page.locator('#quality').input_value(), **page.evaluate(GPU, False))


def exercise(page, width, height, args, result):
    def shot(label):
        page.screenshot(path=args.out / f'{width}-{label}.png', timeout=args.timeout)

    page.wait_for_function("['ready','error'].includes(document.documentElement.dataset.state)")
    state = page.locator('html').get_attribute('data-state')
    if state != 'ready':
        raise RuntimeError('Room entered fallback')
    result['load'] = page.evaluate(r'''() => {
      const entries = performance.getEntriesByType("resource")
      const maps = entries.filter(e => /(?:baked|moon|lit)\.jpg$/.test(new URL(e.name).pathname))
      return {resourceBytes: entries.reduce((a,e)=>a+e.encodedBodySize,0), maps:maps.length,
              compact:maps.filter(e=>e.name.includes('compact-')).length,
              readyMs: Math.round(performance.now())}
    }''')
    if result['load']['maps'] != 6 or (width==390 and result['load']['compact']!=6):
        raise RuntimeError('Incorrect room texture set')
    canvas = page.locator('canvas#world')
    expect(canvas).to_be_visible()
    quality = page.locator('#quality')
    quality.select_option('ultra' if width == 3840 else 'auto')
    result['performance'] = measure(page, args)
    print(width, result['performance'], flush=True)
    if result['performance']['frames'] <= 0:
        raise RuntimeError('Frame counter did not advance')
    shot('home')
    if width == 3840:
        if result['performance']['buffer'] != [3840,2160]:
            result['warnings'].append('Ultra buffer smaller or larger than requested 4K')
        result['tour'] = page.evaluate('''async () => {
          window.room.rain(true); window.room.night(true)
          const intervals=[],start=performance.now(),f0=room.frames
          let prev=start
          for(const v of ['deck','journal','books','window','home']){
            room.go(v)
            const begin=performance.now()
            while(performance.now()-begin<1400){
              await new Promise(requestAnimationFrame)
              const now=performance.now()
              intervals.push(now-prev);prev=now
            }
          }
          intervals.sort((a,b)=>a-b)
          return {fps:(room.frames-f0)*1000/(prev-start),p95ms:intervals[Math.floor(intervals.length*.95)],frames:room.frames-f0,ms:prev-start}
        }''')
        shot('rain')
        return

    def layout():
        problems = page.evaluate("""() => {
            const nodes=[...document.querySelectorAll('header a,header button,select,nav button,#open')]
              .filter(n=>n.getClientRects().length);
            let issues=[];
            if(document.documentElement.scrollWidth>innerWidth+1) issues.push('horizontal overflow');
            const name=n=>n.id||n.dataset.view||n.tagName;
            nodes.forEach((n,i)=>{
                const a=n.getBoundingClientRect();
                if(a.left < -1 || a.top < -1 || a.right>innerWidth+1 || a.bottom>innerHeight+1)
                    issues.push('offscreen '+name(n));
                nodes.slice(i+1).forEach(m=>{
                    const b=m.getBoundingClientRect();
                    if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
                       Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
                        issues.push('overlap '+name(n)+' '+name(m));
                });
            });
            return issues;
        }""")
        result['errors'].extend(problems)

    layout()
    for view in ['deck','journal','window','books','home']:
        btn = page.locator(f'[data-view="{view}"]')
        btn.tap() if width == 390 else btn.click()
        expect(btn).to_have_attribute('aria-current','true')
        page.wait_for_timeout(args.settle)
        if view in ('deck','books','journal'):
            expect(page.locator('#open')).to_be_visible()
            route = dict(deck='radio',journal='me',books='grooves')[view]
            expect(page.locator('#open')).to_have_attribute('href','../#/'+route)
        layout()
        if view != 'home':
            shot(view)
    for control in ('night','rain','lamp','sound'):
        btn = page.locator('#'+control)
        before = btn.get_attribute('aria-pressed')
        btn.click()
        page.wait_for_timeout(args.settle if control == 'night' else 320)
        expect(btn).to_have_attribute('aria-pressed','true' if before == 'false' else 'false')
        if control == 'night':
            shot('night')
            page.click('#rain')
            page.wait_for_timeout(970)
            shot('rain')
            page.click('#rain')
        btn.click()
        expect(btn).to_have_attribute('aria-pressed',before)
    for mode in ('low','medium','high','ultra','auto'):
        quality.select_option(mode)
        page.wait_for_timeout(170)
        expect(quality).to_have_value(mode)
        result.setdefault('qualityBuffers',{})[mode] = page.evaluate(GPU, False)['buffer']
    page.mouse.move(width*.49,height*.48)
    page.mouse.down()
    page.mouse.move(width*.67,height*.57,steps=8)
    page.mouse.up()
    page.mouse.wheel(0,-180)
    page.wait_for_timeout(args.settle)
    shot('explore')
    expect(page.locator('html')).to_have_attribute('data-state','ready')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=Path('D:/SuiRoom/qa'))
    parser.add_argument('--timeout',type=int,default=30000,help='timeout in ms per action')
    parser.add_argument('--sample',type=int,default=4000,help='measurement in ms')
    parser.add_argument('--settle',type=int,default=1250,help='camera transition wait in ms')
    parser.add_argument('--channel',default='auto')
    parser.add_argument('--sizes',default='1440,390,3840')
    args = parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    report = dict(method='Idle frames per elapsed time, headless Chromium. 390 is desktop touch emulation at DPR 2.',results=[])
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(DOCS))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser, channel = launch(pw,args)
        report.update(channel=channel,version=browser.version)
        for width in map(int,args.sizes.split(',')):
            height = {1440:900,390:844,3840:2160}[width]
            page = browser.new_page(viewport=dict(width=width,height=height),is_mobile=width==390,
                                    has_touch=width==390,device_scale_factor=2 if width==390 else 1)
            page.set_default_timeout(args.timeout)
            result = dict(viewport=[width,height],errors=[],warnings=[])
            report['results'].append(result)
            page.on('pageerror',lambda e:result['errors'].append(str(e)))
            page.on('response',lambda r:result['errors'].append(str(r.status)+' '+r.url)
                    if r.status>=400 and not r.url.endswith('favicon.ico') else None)
            page.on('console',lambda c:result['warnings'].append(c.text[:300])
                    if c.type in ('error','warning') and len(result['warnings'])<16 else None)
            try:
                page.goto(f'http://127.0.0.1:{server.server_port}/room/',wait_until='domcontentloaded')
                exercise(page,width,height,args,result)
            except Exception as exc:
                result['errors'].append(str(exc)[:700])
                try:
                    page.screenshot(path=args.out / f'{width}-failure.png',timeout=5000)
                except Exception:
                    pass
            print(width, result['errors'] or 'OK', flush=True)
            (args.out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
            page.context.close()
        browser.close()
        server.shutdown()
    return int(any(r['errors'] for r in report['results']))


if __name__ == '__main__':
    raise SystemExit(main())
