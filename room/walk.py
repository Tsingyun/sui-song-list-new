"""Real pointer hits, homepage navigation and fallback against a local docs server."""
from playwright.sync_api import sync_playwright,expect
import sys
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8764/'
from pathlib import Path
Path('D:/SuiRoom').mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w,h in [(320,720),(390,844),(1440,900)]:
  p=b.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce')
  p.set_default_timeout(15000)
  p.goto(base)
  door=p.locator('.room-door')
  expect(door).to_be_visible()
  p.screenshot(path=f'D:/SuiRoom/home{w}.jpg',clip=dict(x=0,y=0,width=w,height=200))
  door.click()
  p.wait_for_function('window.room?.frames>2')
  print(w,'room opened')
  if w!=1440:
   p.close()
   continue
  p.context.set_offline(True)
  for x,y,view in [(550,518,'deck'),(713,590,'journal'),(1240,360,'books'),(640,290,'window')]:
   p.mouse.click(x,y)
   expect(p.locator('[aria-current=true]')).to_have_attribute('data-view',view)
   p.click('[data-view=home]')
   p.wait_for_timeout(100)
  p.mouse.click(880,435)
  expect(p.locator('#lamp')).to_have_attribute('aria-pressed','false')
  p.click('#full')
  p.wait_for_function('!!document.fullscreenElement')
  p.click('#full')
  p.wait_for_function('!document.fullscreenElement')
  print('offline hits and fullscreen OK')
  p.close()
 p=b.new_page()
 p.add_init_script('HTMLCanvasElement.prototype.getContext=()=>null')
 p.goto(base+'room/')
 expect(p.locator('#fallback')).to_be_visible()
 print('fallback OK')
 b.close()
