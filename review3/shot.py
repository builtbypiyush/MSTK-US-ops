import asyncio, sys
from playwright.async_api import async_playwright
# usage: shot.py port name=path,name=path ...
PORT = sys.argv[1]; PAGES = [x.split('=', 1) for x in sys.argv[2].split(',')]
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for vw, tag in [((1440, 900), 'd'), ((390, 844), 'm')]:
      pg = await b.new_page(viewport={'width': vw[0], 'height': vw[1]})
      errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
      for name, path in PAGES:
        await pg.goto(f'http://localhost:{PORT}' + path, wait_until='networkidle'); await pg.wait_for_timeout(2000)
        await pg.screenshot(path=f'/home/claude/mstack-ops/shots/rw1-{name}-{tag}.png', full_page=True)
        sw = await pg.evaluate('document.documentElement.scrollWidth')
        h1 = await pg.evaluate("(()=>{const h=document.querySelector('h1');return h?[h.innerText.split(/\\s+/).length,h.innerText]:null})()")
        sub = await pg.evaluate("(()=>{const s=document.querySelector('.kt-sub');return s?Math.round(s.getBoundingClientRect().height):null})()")
        print(tag, name, 'scrollW', sw, 'h1', h1, 'subH', sub, 'errors', errs[:3]); errs.clear()
      await pg.close()
    await b.close()
asyncio.run(main())
