import asyncio, sys
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1440,'height':900})
    for path in sys.argv[1].split(','):
      await pg.goto('http://localhost:3300'+path, wait_until='networkidle'); await pg.wait_for_timeout(1200)
      t = await pg.evaluate("document.querySelector('main')?document.querySelector('main').innerText:document.body.innerText")
      title = await pg.title()
      print('=====', path, '| title:', title); print(t[:3500])
    await b.close()
asyncio.run(main())
