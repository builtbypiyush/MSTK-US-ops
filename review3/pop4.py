import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for path in ['/lanes','/today','/rca']:
      pg = await b.new_page(viewport={'width': 390, 'height': 844})
      await pg.goto('http://localhost:3300'+path, wait_until='networkidle'); await pg.wait_for_timeout(1500)
      btns = pg.locator('.kq button')
      for i in range(min(await btns.count(),6)):
        try:
          await btns.nth(i).scroll_into_view_if_needed(); await btns.nth(i).click(); await pg.wait_for_timeout(300)
          pops = pg.locator('.pop')
          for j in range(await pops.count()):
            if await pops.nth(j).is_visible():
              bb = await pops.nth(j).bounding_box()
              print(path, i, bb and (round(bb['x']), round(bb['x']+bb['width'])), (await pops.nth(j).inner_text()).replace('\n',' / ')[:260])
          await pg.screenshot(path=f'/home/claude/mstack-ops/review3/m{path.replace("/","_")}_pop{i}.png')
          await pg.keyboard.press('Escape'); await pg.mouse.click(2, 300); await pg.wait_for_timeout(200)
        except Exception as e: print('err', path, i, str(e)[:80])
      await pg.close()
    await b.close()
asyncio.run(main())
