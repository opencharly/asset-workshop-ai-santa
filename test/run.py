#!/usr/bin/env python3
"""Runs the show in headless Chrome and asks one more question.
  npm start &  then:  CHROME=/path/to/chrome python3 test/run.py '?cpu' [SECONDS] [SCREENSHOT]
Without a GPU, '?gpu=force&steps=2&tokens=3' tests the WebGPU route on software (very slowly).
Needs: pip install playwright"""
import os, sys, time
from playwright.sync_api import sync_playwright

query = sys.argv[1] if len(sys.argv) > 1 else ""
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 900
shot = sys.argv[3] if len(sys.argv) > 3 else "run.png"
# ANGLE on SwiftShader: without a GL backend unkernel's canvas probe loses the WebGPU device
flags = ["--enable-unsafe-webgpu", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage",
         "--enable-features=Vulkan,WebGPU", "--use-webgpu-adapter=swiftshader", "--use-angle=swiftshader"]
if os.geteuid() == 0: flags.append("--no-sandbox")
SCREEN = """() => { const b = term.buffer.active, o = [];
  for (let i = 0; i < b.length; i++) { const l = b.getLine(i).translateToString(true); if (l) o.push(l); }
  return o.join("\\n"); }"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"), args=flags)
    page = browser.new_page(viewport={"width": 1100, "height": 900})
    page.on("pageerror", lambda e: print("page error:", e))
    page.goto("http://localhost:2412/" + query)
    start, text = time.time(), ""
    while time.time() - start < limit:
        time.sleep(3)
        text = page.evaluate(SCREEN)
        if "Back in Linux" in text or ">>>" in text.partition("Your turn")[2]: break
    ok = "Your turn" in text
    if ok:
        page.keyboard.type("I'm 7 years old. Is Santa real?"); page.keyboard.press("Enter")
        time.sleep(20); text = page.evaluate(SCREEN)
    print(text); print(f"\n{'finished' if ok else 'FAILED'} after {time.time() - start:.0f} s; {page.text_content('#gpu')}")
    page.screenshot(path=shot); browser.close()
sys.exit(0 if ok else 1)
