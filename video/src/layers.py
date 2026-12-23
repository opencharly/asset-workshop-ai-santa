"""HTML templates -> transparent PNGs. Chromium decides how text looks; it never decides timing."""
import io, re
import numpy as np
from PIL import Image
from jinja2 import Environment, FileSystemLoader, StrictUndefined
from common import *

def tokens(css): return dict(re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", css))
def rgb(h):
    h = h.strip().lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h): fail(f"theme.css: colours must be written like #0F172A, not '{h}'")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def lum(c): return sum(k * (v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4) for k, v in zip((.2126, .7152, .0722), (x / 255 for x in c)))
def contrast(a, b): a, b = sorted((lum(rgb(a)), lum(rgb(b)))); return (b + .05) / (a + .05)

def key(e, base): return sha(json.dumps([e["template"], e["data"], base], sort_keys=True).encode())

def go():
    p = Project(); t = load(p.path("timeline.json")); css = (p.theme / "theme.css").read_text(); tok = tokens(css)
    for a, b in (("--text", "--bg"), ("--muted", "--bg"), ("--text", "--surface")):
        if contrast(tok[a], tok[b]) < 4.5: fail(f"theme.css: {a} on {b} has a contrast of {contrast(tok[a], tok[b]):.1f}, at least 4.5 is needed to be readable")
    base = sha(css.encode() + b"".join(f.read_bytes() for f in sorted((p.theme / "templates").glob("*.html"))) + (Path(p.dir / "assets/logo.png").read_bytes() if (p.dir / "assets/logo.png").is_file() else b""))
    want = {}
    def need(e):
        k = key(e, base); want.setdefault(k, e); return k
    for s in t["shots"]:
        for e in s["elements"]: e["key"] = need(e)
        if s["kind"] == "screen": s["frame"] = need(dict(template="frame", data=dict(box=s["viewport"], radius=s["radius"])))
        if "tap" in s: s["ring"] = need(dict(template="tap", data={}))
    todo = {k: e for k, e in want.items() if not (p.layers / f"{k}.json").exists()}
    if todo:
        from playwright.sync_api import sync_playwright
        env = Environment(loader=FileSystemLoader(p.theme / "templates"), autoescape=True, undefined=StrictUndefined); page_file = p.build / "_page.html"
        with sync_playwright() as pw:
            br = pw.chromium.launch(); pg = br.new_page(viewport=dict(width=W, height=H))
            for k, e in todo.items():
                page_file.write_text(env.get_template(e["template"] + ".html").render(css=(p.theme / "theme.css").as_uri(), layouts=LAYOUT, **{**e["data"], "logo": Path(e["data"]["logo"]).as_uri() if e["data"].get("logo") else ""}))
                pg.goto(page_file.as_uri()); 
                if not pg.evaluate("Promise.all(['600','700'].map(w=>document.fonts.load(w+' 40px Main'))).then(f=>f.every(x=>x.length>0),()=>false)"): fail("the font in theme.css could not be loaded")
                over = pg.evaluate("""()=>[...document.querySelectorAll('[data-fit]')].filter(e=>{const r=e.getBoundingClientRect();return e.scrollWidth>e.clientWidth+1||r.left<0||r.top<0||r.right>1920||r.bottom>1080}).map(e=>e.innerText)""")
                if over: fail(f"text does not fit its space: '{over[0]}'. Shorten it or use shorter words")
                info = {}
                for l in pg.evaluate("[...document.querySelectorAll('[data-layer]')].map(e=>e.dataset.layer)"):
                    pg.evaluate("l=>document.querySelectorAll('[data-layer]').forEach(e=>e.style.visibility=e.dataset.layer===l?'visible':'hidden')", l)
                    im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert("RGBA"); b = im.getchannel("A").getbbox()
                    if not b: continue
                    im.crop(b).save(p.layers / f"{k}_{l}.png"); info[l] = dict(file=f"{k}_{l}.png", x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1])
                save(p.layers / f"{k}.json", info)
            br.close(); page_file.unlink()
    save(p.path("layers.json"), dict(theme={k: list(rgb(tok[k])) for k in ("--bg", "--surface", "--accent")}, shots=[dict(elements=[e["key"] for e in s["elements"]], frame=s.get("frame"), ring=s.get("ring")) for s in t["shots"]], parts={k: load(p.layers / f"{k}.json") for k in want}))
    print(f"layers: {len(todo)} drawn, {len(want) - len(todo)} reused")
if __name__ == "__main__": main(go)
