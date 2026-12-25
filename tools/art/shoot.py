"""Render the built pages to WebP. usage: shoot.py <html dir> <out dir> [ids]"""
import sys, glob, os, io
from playwright.sync_api import sync_playwright
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
os.makedirs(out, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 720, 'height': 960}, device_scale_factor=1.125).new_page()
    for f in sorted(glob.glob(src + '/*.html')):
        i = os.path.basename(f)[:-5]
        if only and i not in only: continue
        pg.goto('file://' + os.path.abspath(f)); pg.evaluate('document.fonts.ready')
        pg.evaluate("""()=>{for(const el of document.querySelectorAll('.fit')){const max=+el.dataset.max;el.style.bottom='auto';let best=1;
          for(let z=1.7;z>=0.7;z-=0.015){el.style.zoom=z;el.style.width=(720/z)+'px';const b=el.lastElementChild.getBoundingClientRect().bottom;const w=el.scrollWidth*z;if(b<=max&&w<=722){best=z;break}}
          el.style.zoom=best;el.style.width=(720/best)+'px'}}""")
        ov = pg.evaluate("(()=>{const c=[...document.querySelectorAll('.c')].map(e=>e.scrollHeight-e.clientHeight);return Math.max(0,...c)})()")
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); im.save(f'{out}/{i}.webp', quality=80, method=5)
        if ov > 2: print('OVERFLOW', i, ov)
    b.close()
