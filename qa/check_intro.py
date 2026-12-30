"""One wheel notch or swipe must finish the stage and reveal recent performances."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import sitelib


def check(browser,base,w,h,reduce=False):
    mobile=w<500
    p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile,
                       reduced_motion='reduce' if reduce else 'no-preference')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('https://**/*',lambda r:r.abort())
    p.goto(base,wait_until='domcontentloaded')
    p.wait_for_timeout(650)
    if mobile:
        c=p.context.new_cdp_session(p)
        for action,y in [('touchStart',480),('touchMove',450),('touchMove',380),('touchEnd',0)]:
            c.send('Input.dispatchTouchEvent',dict(type=action,touchPoints=[dict(x=160,y=y)] if y else []))
    else:
        p.mouse.move(w//2,h//2)
        p.mouse.wheel(0,100)
    p.wait_for_timeout(420)
    mid=p.evaluate("Number(homeStage.style.getPropertyValue('--p'))")
    if w==1280 and not reduce:
        for _ in range(4):
            p.mouse.wheel(0,120)
    p.wait_for_timeout(1000)
    gap=p.evaluate("homeNews.getBoundingClientRect().top-document.querySelector('.site-head').getBoundingClientRect().bottom")
    print(w,reduce,mid,gap,flush=True)
    if len(sys.argv)>1 and not reduce:
        p.screenshot(path=Path(sys.argv[1])/f'after-{w}.png')
    assert 30 <= gap <= 49 and p.evaluate('homeStage.getBoundingClientRect().bottom <= document.querySelector(".site-head").offsetHeight+1') and not errors,errors
    if not reduce:
        assert mid>0 and p.evaluate("Number(homeStage.style.getPropertyValue('--p'))")==1
    if not mobile:
        start=p.evaluate('scrollY')
        p.mouse.wheel(0,90)
        p.wait_for_timeout(250)
        assert 60 < p.evaluate('scrollY')-start < 120
        p.evaluate("scrollTo({top:0,behavior:'instant'})")
        p.mouse.wheel(0,80)
        p.wait_for_timeout(220)
        p.evaluate("location.hash='#/songs'")
        p.wait_for_timeout(1100)
        assert p.evaluate("scrollY<5 && !!document.querySelector('#songSearch')")
    p.close()


if __name__=='__main__':
    server,base=sitelib.serve()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch()
            for size in [(1440,900),(1280,800),(390,844),(320,700),(1440,900,True)]:
                check(b,base,*size)
            b.close()
    finally:
        server.shutdown()
