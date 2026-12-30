import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    pg = await b.new_page(viewport={'width': 1440, 'height': 900})
    await pg.goto('http://localhost:3300/', wait_until='networkidle'); await pg.wait_for_timeout(1500)
    btns = pg.locator('.kq button')
    n = await btns.count(); print('kq buttons', n)
    for i in range(n):
      await btns.nth(i).click(); await pg.wait_for_timeout(300)
      pops = pg.locator('.pop, [role=dialog], [role=tooltip]')
      txt = []
      for j in range(await pops.count()):
        if await pops.nth(j).is_visible(): txt.append(await pops.nth(j).inner_text())
      print('--- pop', i, txt)
      await pg.screenshot(path=f'/home/claude/mstack-ops/review3/d_pop{i}.png')
      await pg.keyboard.press('Escape'); await pg.mouse.click(5, 880); await pg.wait_for_timeout(200)
    # i buttons
    ib = pg.locator('button:has-text("i")')
    for g in ['Flow','Clocks','Money','More']:
      await pg.click(f'button.nv-g:has-text("{g}")'); await pg.wait_for_timeout(300)
      print('menu', g, (await pg.locator('.nv-menu, .nv-d').first.inner_text())[:300].replace('\n',' | ') if await pg.locator('.nv-menu').count() else 'no .nv-menu')
      await pg.screenshot(path=f'/home/claude/mstack-ops/review3/d_menu_{g}.png', clip={'x':700,'y':0,'width':740,'height':500})
      await pg.mouse.click(5, 880); await pg.wait_for_timeout(200)
    m = await b.new_page(viewport={'width': 390, 'height': 844})
    await m.goto('http://localhost:3300/', wait_until='networkidle'); await m.wait_for_timeout(1500)
    await m.click('.nv-m button'); await m.wait_for_timeout(400)
    await m.screenshot(path='/home/claude/mstack-ops/review3/m_menu.png')
    await m.click('.nv-m button'); await m.wait_for_timeout(300)
    mb = m.locator('.kq button')
    for i in range(await mb.count()):
      await mb.nth(i).scroll_into_view_if_needed(); await mb.nth(i).click(); await m.wait_for_timeout(300)
      await m.screenshot(path=f'/home/claude/mstack-ops/review3/m_pop{i}.png')
      await m.keyboard.press('Escape'); await m.mouse.click(5, 5); await m.wait_for_timeout(200)
    await b.close()
asyncio.run(main())
