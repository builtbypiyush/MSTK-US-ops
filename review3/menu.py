import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    pg = await b.new_page(viewport={'width': 1440, 'height': 700})
    await pg.goto('http://localhost:3306/today', wait_until='networkidle')
    await pg.click('button.nv-g:has-text("Clocks")'); await pg.wait_for_timeout(300)
    await pg.screenshot(path='/home/claude/mstack-ops/review3/menu-d.png')
    await pg.click('h1'); await pg.wait_for_timeout(200)
    print('menu closed', await pg.locator('.nv-menu').count())
    await pg.click('.kt-nums .kq button'); await pg.wait_for_timeout(200)
    await pg.screenshot(path='/home/claude/mstack-ops/review3/pop-d.png', clip={'x':0,'y':150,'width':1440,'height':300})
    m = await b.new_page(viewport={'width': 390, 'height': 844})
    await m.goto('http://localhost:3306/', wait_until='networkidle')
    await m.click('.nv-m button'); await m.wait_for_timeout(300)
    await m.screenshot(path='/home/claude/mstack-ops/review3/menu-m.png')
    await m.click('.nv-m button'); await m.wait_for_timeout(200)
    await m.click('.ov-ch .kq button'); await m.wait_for_timeout(200)
    await m.screenshot(path='/home/claude/mstack-ops/review3/pop-m.png')
    await b.close()
asyncio.run(main())
