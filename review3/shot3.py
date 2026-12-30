import asyncio, sys
from playwright.async_api import async_playwright
PAGES = sys.argv[1].split(',')
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for vw, tag in [((1440, 900), 'd'), ((390, 844), 'm')]:
      pg = await b.new_page(viewport={'width': vw[0], 'height': vw[1]})
      for path in PAGES:
        await pg.goto('http://localhost:3300' + path, wait_until='networkidle'); await pg.wait_for_timeout(2000)
        name = path.strip('/').replace('/', '_') or 'overview'
        await pg.screenshot(path=f'/home/claude/mstack-ops/review3/{tag}_{name}.png', full_page=True)
        await pg.screenshot(path=f'/home/claude/mstack-ops/review3/{tag}_{name}_fold.png')
      await pg.close()
    await b.close()
asyncio.run(main())
