"""Draws the screens of a made-up app, so the system can be tried without real screenshots."""
from pathlib import Path
from playwright.sync_api import sync_playwright
D = Path(__file__).parent / "assets"; (D / "screens").mkdir(parents=True, exist_ok=True)
CSS = """*{box-sizing:border-box;margin:0}body{font:500 17px Inter,DejaVu Sans,sans-serif;color:#1f2937;background:#f6f7f9;width:1200px;height:750px;display:flex}
nav{width:210px;background:#14532d;color:#dcfce7;padding:26px 20px}nav b{display:block;font-size:23px;margin-bottom:34px;color:#fff}nav p{padding:11px 12px;border-radius:9px;margin-bottom:5px}nav .on{background:#166534;color:#fff}
main{flex:1;padding:30px 36px}h1{font-size:27px;margin-bottom:20px}.card{background:#fff;border:1px solid #e5e7eb;border-radius:13px;padding:18px 22px;margin-bottom:12px}.row{display:flex;justify-content:space-between;align-items:center}
.m{color:#6b7280;font-size:15px;margin-top:4px}.tag{padding:5px 13px;border-radius:20px;font-size:14px;background:#fef3c7;color:#92400e}.g{background:#dcfce7;color:#166534}.btn{background:#16a34a;color:#fff;padding:14px 26px;border-radius:10px;font-weight:700;display:inline-block}
.s{background:#fff;border:2px solid #d1d5db;border-radius:11px;padding:15px 18px;margin-bottom:18px;font-size:19px}.f{border-color:#16a34a}.bar{height:9px;border-radius:9px;background:#e5e7eb;margin:20px 0 10px}.bar i{display:block;height:100%;border-radius:9px;background:#16a34a}"""
def page(on, body): return f"<style>{CSS}</style><nav><b>Parcelle</b>" + "".join(f"<p class='{'on' if x == on else ''}'>{x}</p>" for x in ("Questions", "Orders", "Parcels", "Replies")) + f"</nav><main>{body}</main>"
def item(a, b, tag, g="", id=""): return f"<div class='card row' id='{id}'><div>{a}<div class='m'>{b}</div></div><span class='tag {g}'>{tag}</span></div>"
def steps(n): return "<div class='card' id='track'><b>Parcel</b><div class='bar'><i style='width:%d%%'></i></div><div class='row m'><span>Packed</span><span>Shipped</span><span>Out for delivery</span><span>Delivered</span></div></div>" % n
draft = "Hello,<br><br>your wooden train is out for delivery and arrives today.<br><br>Best wishes"
S = {
 "01_questions": page("Questions", "<h1>Open questions</h1>" + item("Where is my order?", "Customer A, 5 minutes ago", "New", id="first") + item("Can I change the colour?", "Customer B, 20 minutes ago", "Open") + item("Wrong size arrived", "Customer C, 1 hour ago", "Open") + item("Do you ship abroad?", "Customer D, 2 hours ago", "Open")),
 "02_question": page("Questions", "<h1>Where is my order?</h1><div class='card'>Hi, I ordered a wooden train as a present. Can you tell me when it arrives?<div class='m'>Customer A</div></div><span class='btn' id='find'>Find the order</span>"),
 "03_search": page("Orders", "<h1>Orders</h1><div class='s f' id='box'>wooden tr|</div>" + item("Order 1042", "Wooden train", "Match", "g", "hit") + item("Order 1017", "Wooden tray", "Match", "g")),
 "05_parcel": page("Parcels", "<h1>Parcel for order 1042</h1>" + steps(66) + item("Out for delivery", "Today, 8:12", "Latest", "g", "latest") + item("Arrived at the depot", "Yesterday, 19:40", "Done") + item("Picked up", "Yesterday, 11:05", "Done")),
 "06_draft": page("Replies", "<h1>Reply to Customer A</h1><div class='card' style='min-height:210px;line-height:1.6'>Hello,<br><br><span style='color:#9ca3af'>Writing a reply from the parcel status...</span></div>"),
 "07_ready": page("Replies", f"<h1>Reply to Customer A</h1><div class='card' id='text' style='min-height:210px;line-height:1.6'>{draft}</div><span class='btn' id='send'>Send reply</span>"),
 "08_sending": page("Replies", f"<h1>Reply to Customer A</h1><div class='card' style='min-height:210px;line-height:1.6;opacity:.6'>{draft}</div><span class='btn' style='opacity:.6'>Sending...</span>"),
 "09_done": page("Questions", "<h1>Open questions</h1><div class='card row' style='background:#dcfce7;border-color:#86efac'><div><b>Answered: Where is my order?</b><div class='m'>Reply sent to Customer A</div></div><span class='tag g'>Done</span></div>" + item("Can I change the colour?", "Customer B, 20 minutes ago", "Open") + item("Wrong size arrived", "Customer C, 1 hour ago", "Open") + item("Do you ship abroad?", "Customer D, 2 hours ago", "Open"))}
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport=dict(width=1200, height=750), device_scale_factor=2)
    for k, h in S.items():
        pg.set_content(h); pg.screenshot(path=D / "screens" / f"{k}.png")
        print(k, pg.evaluate("Object.fromEntries([...document.querySelectorAll('[id]')].map(e=>{const r=e.getBoundingClientRect();return [e.id,[r.x,r.y,r.width,r.height].map(v=>Math.round(v*2))]}))"))
    pg.set_viewport_size(dict(width=400, height=100)); pg.set_content("<body style='margin:0;font:700 62px Inter,sans-serif;color:#F8FAFC'><span id=l style='display:inline-flex;align-items:center;gap:18px'><i style='width:64px;height:64px;border-radius:17px;background:#22C55E'></i></span>")
    pg.locator("#l").screenshot(path=D / "logo.png", omit_background=True); b.close()
