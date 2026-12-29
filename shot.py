import asyncio, sys
from playwright.async_api import async_playwright
PAGES = sys.argv[1].split(',')
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for vw, tag in [((1440, 900), 'd'), ((390, 844), 'm')]:
      pg = await b.new_page(viewport={'width': vw[0], 'height': vw[1]})
      errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
      for path in PAGES:
        await pg.goto('http://localhost:3300' + path, wait_until='networkidle'); await pg.wait_for_timeout(2500)
        name = path.strip('/').replace('/', '_') or 'today'
        await pg.screenshot(path=f'/home/claude/mstack-ops/shots/r_{tag}_{name}.png', full_page=True)
        sw = await pg.evaluate('document.documentElement.scrollWidth')
        print(tag, path, 'scrollW', sw, 'errors', errs[:3]); errs.clear()
      await pg.close()
    await b.close()
asyncio.run(main())
