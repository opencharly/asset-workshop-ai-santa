"""slots.json + scene plan -> timeline.json: every frame number and position, and nothing left to decide."""
import cv2
from common import *

SHOT = {"screen", "card", "text", "sub", "priority", "size", "enter", "caption", "zoom", "label", "spotlight", "tap", "stamp", "at"}

def check(story, p):
    if set(story) - {"video", "scenes"}: fail(f"unknown top-level field: {set(story) - {'video', 'scenes'}}")
    v = story.get("video") or {}
    if set(v) - {"layout", "length", "screens", "snow"}: fail(f"unknown video field: {set(v) - {'layout', 'length', 'screens', 'snow'}}")
    if v.get("layout", "desktop") not in LAYOUT: fail(f"layout must be one of {list(LAYOUT)}")
    order = list(ROLES); last = -1; sizes = {}
    for n, c in enumerate(story.get("scenes") or fail("the scene plan has no scenes"), 1):
        r = c.get("role")
        if set(c) - {"role", "shots"}: fail(f"scene {n}: unknown field {set(c) - {'role', 'shots'}}")
        if r not in ROLES: fail(f"scene {n}: unknown role '{r}'. Roles are {', '.join(ROLES)}")
        if order.index(r) < last or (order.index(r) == last and r != "step"): fail(f"scene {n}: role '{r}' is repeated or out of order")
        last = order.index(r)
        if not c.get("shots"): fail(f"scene {n} ({r}) has no shots")
        for k, s in enumerate(c["shots"], 1):
            w = f"scene {n} ({r}), shot {k}"
            if set(s) - SHOT: fail(f"{w}: unknown field {', '.join(set(s) - SHOT)}")
            if ("screen" in s) == ("card" in s): fail(f"{w}: needs exactly one of 'screen' or 'card'")
            if s.get("enter", "cut") not in MOVE: fail(f"{w}: enter must be one of {list(MOVE)}")
            if s.get("size", "normal") not in ("normal", "large"): fail(f"{w}: size must be normal or large")
            if s.get("priority", 2) not in (1, 2, 3): fail(f"{w}: priority must be 1, 2 or 3")
            if "card" in s:
                if s["card"] not in ("statement", "title", "end", "blank"): fail(f"{w}: unknown card '{s['card']}'")
                if s["card"] != "blank" and not s.get("text"): fail(f"{w}: the card has no text")
                for f, lim in (("text", s["card"]), ("sub", "sub")):
                    if s.get(f) and words(s[f]) > WORD_LIMIT.get(lim, 99): fail(f"{w}: '{f}' has {words(s[f])} words, the limit is {WORD_LIMIT[lim]}")
                bad = {"caption", "zoom", "label", "tap", "spotlight", "stamp"} & set(s)
                if bad: fail(f"{w}: a card cannot have {', '.join(bad)}")
                continue
            if s["screen"] not in sizes:
                im = cv2.imread(str(p.screen(s["screen"])))
                if im is None: fail(f"{w}: screenshot not found or unreadable: {s['screen']}")
                sizes[s["screen"]] = (im.shape[1], im.shape[0])
            sw, sh = sizes[s["screen"]]
            cap, lab = val(s, "caption", "text"), s.get("label")
            if cap and words(cap) > WORD_LIMIT["caption"]: fail(f"{w}: the caption has {words(cap)} words, the limit is {WORD_LIMIT['caption']}")
            if lab and words(lab.get("text", "")) > WORD_LIMIT["label"]: fail(f"{w}: the label has {words(lab['text'])} words, the limit is {WORD_LIMIT['label']}")
            if s.get("size", "large" if r == "reveal" else "normal") == "large" and (cap or lab): fail(f"{w}: large shots have no room for a caption or label. Set size: normal")
            if lab and v.get("layout") == "wide": fail(f"{w}: the wide layout has no room for a label beside the picture. Use a zoom")
            st = s.get("stamp")
            if st is not None and (not isinstance(st, dict) or set(st) - {"text", "good", "at"} or not st.get("text")): fail(f"{w}: a stamp needs a text, and may say good: true")
            if st and words(st["text"]) > WORD_LIMIT["stamp"]: fail(f"{w}: the stamp has {words(st['text'])} words, the limit is {WORD_LIMIT['stamp']}")
            if s.get("spotlight") and not lab: fail(f"{w}: spotlight needs a label with a target")
            for f, b in (("zoom", val(s, "zoom", "box")), ("label target", (lab or {}).get("target")), ("tap target", (s.get("tap") or {}).get("target"))):
                if b is None:
                    if (f == "label target" and lab) or (f == "tap target" and s.get("tap")): fail(f"{w}: {f} is missing")
                    continue
                if len(b) != 4 or b[2] <= 0 or b[3] <= 0 or b[0] < 0 or b[1] < 0 or b[0] + b[2] > sw or b[1] + b[3] > sh: fail(f"{w}: {f} {b} lies outside the {sw}x{sh} screenshot")
        if r == "tap" and not any(s.get("tap") for s in c["shots"]): fail(f"scene {n} (tap): one shot needs a 'tap' target")
    return sizes

def val(s, k, inner):
    v = s.get(k); return v.get(inner) if isinstance(v, dict) else v
def at(s, k):
    v = s.get(k); return v.get("at", "auto") if isinstance(v, dict) else "auto"

def widen(b, ar):
    x, y, w, h = map(float, b)
    if w / h < ar: n = h * ar; return [x - (n - w) / 2, y, n, h]
    n = w / ar; return [x, y - (n - h) / 2, w, n]

def inside(b, full):
    x, y, w, h = b; X, Y, WW, HH = full
    return [min(max(x, X), X + WW - w), min(max(y, Y), Y + HH - h), w, h]

class Pulse:
    """Beats of this track in video time; half-second steps where there is no clear beat."""
    def __init__(self, m, slots):
        a, b = slots["excerpt"]
        self.beats = [(x["t"] - a, x["reliable"]) for x in m["beats"] if a <= x["t"] <= b]
        self.hits = [(e["t"] - a, e["strength"]) for e in m["events"] if e["type"] in ("hit", "rise") and a <= e["t"] <= b]
        self.peaks = self.hits + [(e["t"] - a, e["strength"]) for e in m["events"] if e["type"] == "peak" and a <= e["t"] <= b]
    def strongest(self, a, b):
        """The strongest moment from a to b, the first of equals; a when there is none."""
        return max(((s, -t) for t, s in self.peaks if a <= t <= b), default=(0, -a))[1] * -1
    def nth(self, start, n):
        t, left = start, n
        while left > 0:
            nxt = next((x for x, ok in self.beats if ok and x > t + 2.5 / FPS), None)
            if nxt is None or nxt - t > 1.2:
                nxt = t + .5; h = min(self.hits, key=lambda h: abs(h[0] - nxt), default=None)
                if h and abs(h[0] - nxt) <= .15: nxt = h[0]
            t = nxt; left -= 1
        return t
    def after(self, t): return self.nth(t - 3 / FPS, 1)
    def snap(self, t, r):
        o = [(s - abs(x - t) / r * .5, x) for x, s in self.hits if abs(x - t) <= r] or [(0 - abs(x - t), x) for x, ok in self.beats if ok and abs(x - t) <= r]
        return max(o)[1] if o else t

def resolve(v, pulse, start, length, auto):
    if v in (None, "auto"): return auto
    if isinstance(v, (int, float)): return start + v
    v = str(v)
    try:
        if v.startswith("beat+"): return pulse.nth(start, int(v[5:]))
        if v.endswith("%"): return start + length * float(v[:-1]) / 100
    except ValueError: pass
    fail(f"cannot read the time '{v}'. Use auto, beat+4, 40% or seconds")

def compile_story(m, slots, story, p):
    sizes = check(story, p); lay = LAYOUT[(story.get("video") or {}).get("layout", "desktop")]
    layout = (story.get("video") or {}).get("layout", "desktop"); pulse = Pulse(m, slots); notes = list(slots["notes"]); flat = []
    sl = slots["slots"]; end = slots["length"]
    for i, slot in enumerate(sl):
        role, a = slot["role"], slot["t"]; b = sl[i + 1]["t"] if i + 1 < len(sl) else end
        shots = [dict(s) for s in story["scenes"][slot["scene"]]["shots"]]; hand = any(s.get("at", "auto") != "auto" for s in shots)
        quiet = None                                                    # a silence before the tap: plain background
        if role == "tension":
            for e in m["events"]:
                if e["type"] == "silence" and abs(e["end"] - slots["excerpt"][0] - b) < .2 and e["t"] - slots["excerpt"][0] > a + 1: quiet = e["t"] - slots["excerpt"][0]
        for pr in (3, 2):
            while sum(shot_need(role, s) for s in shots) > b - a + .06 and len(shots) > 1 and any(s.get("priority", 2) == pr for s in shots):
                k = max(k for k, s in enumerate(shots) if s.get("priority", 2) == pr)
                notes.append(f"{slot['name']}: left out {shots[k].get('screen') or shots[k].get('text')} (only {b - a:.1f} s of music)"); shots.pop(k)
        if sum(shot_need(role, s) for s in shots) > b - a + .3: fail(f"{slot['name']}: its essential shots need {sum(shot_need(role, s) for s in shots):.1f} s but have {b - a:.1f} s")
        st = [a]; extra = max(0, (b - a) - sum(shot_need(role, s) for s in shots)); t = a
        wish = [(3.9 if s.get("zoom") else 2.9) if s.get("label") else 1.2 if s.get("zoom") else 0 for s in shots]   # time to show a zoom and a label
        fair = min(1, extra / sum(wish)) if sum(wish) else 0; rest = (extra - fair * sum(wish)) / len(shots)
        for k, s in enumerate(shots[1:], 1):
            each = shot_need(role, shots[k - 1]) + wish[k - 1] * fair + rest; left = sum(shot_need(role, x) for x in shots[k:])
            lo = st[-1] + shot_need(role, shots[k - 1]); hi = b - left; want = t + each; t = want
            if s.get("at", "auto") == "auto":
                x = pulse.snap(want, .15 * each); x = x if lo - .02 <= x <= hi + .02 else max(lo, min(hi, want))
            else:
                x = resolve(s["at"], pulse, a, b - a, None)
                if x < st[-1] + shot_min(role) - .02 or x > b - shot_min(role) + .02: fail(f"{slot['name']}, shot {k + 1}: 'at: {s['at']}' leaves a shot shorter than {shot_min(role)} s")
            st.append(x)
        for k, s in enumerate(shots):
            z = st[k + 1] if k + 1 < len(st) else b
            flat.append(dict(role=role, name=slot["name"], first=k == 0, a=st[k], b=z, s=s, cue=slot["precision"] if k == 0 else None))
        if quiet: flat[-1]["b"] = quiet; flat.append(dict(role=role, name=slot["name"], first=False, a=quiet, b=b, s=dict(card="blank", enter="cut"), cue=None))
    for f in flat: f["A"], f["B"] = frame(f["a"]), frame(f["b"])
    out = []
    for i, f in enumerate(flat):
        s, role, A, B = f["s"], f["role"], f["A"], f["B"]
        ent = s.get("enter") or ("cut" if f["first"] and role in ("intro", "tap", "reveal") else "slide")
        if s.get("card") == "blank" or i == 0: ent = "cut"
        nx = flat[i + 1] if i + 1 < len(flat) else None
        x = dict(i=i, role=role, name=f["name"], start=A, end=B, enter=ent, cue=f["cue"], elements=[], what=s.get("screen") or s.get("text") or "blank")
        out.append(x)
        if i: out[i - 1]["exit"] = dict(type=ent, frames=min(MOVE[ent], (A - out[i - 1]["start"]) // 3))
        x["_nx"] = nx is not None; x["_f"] = f
    for x in out:
        f = x.pop("_f"); x.pop("_nx"); w = f"{f['name']}, {x['what']}"; s, role, A, B = f["s"], f["role"], x["start"], x["end"]; a = f["a"]
        ex = x.setdefault("exit", dict(type="end", frames=min(FINAL_FADE, (B - A) // 3))); gone = B - ex["frames"]          # overlays leave before the next move
        T = lambda t: frame(t)
        add = lambda tpl, data, t0, t1, anim, layer=None: x["elements"].append(dict(template=tpl, data=data, layer=layer, start=t0, end=t1, anim=anim))
        if "card" in s:
            x["kind"] = "card"
            if s["card"] == "blank": continue
            d = dict(text=str(s["text"]), sub=str(s.get("sub") or ""), logo=p.logo)
            t0 = A if x["i"] else T(min(pulse.after(a + .2), a + 1))
            if s["card"] == "statement": add("statement", d, t0, B + 1, "rise", "text")
            else:
                t1 = T(pulse.nth(t0 / FPS, 1)); t2 = T(pulse.nth(t1 / FPS, 1))
                if s["card"] == "title": parts = [("logo", t0), ("text", t0), ("sub", t1)]
                else: parts = [("logo", t0), ("text", t1), ("sub", t2)]
                for l, t in parts:
                    if (l == "logo" and not d["logo"]) or (l == "sub" and not d["sub"]): continue
                    add(s["card"], d, t, B + 1, "rise", l)
            continue
        size = s.get("size") or ("large" if role == "reveal" else "normal"); vp = lay[size]; ar = vp[2] / vp[3]; sw, sh = sizes[s["screen"]]
        full = widen([0, 0, sw, sh], ar)
        x.update(kind="screen", screen=s["screen"], viewport=list(vp), radius=lay["radius"], crop=full, src=[sw, sh])
        cap, lab, zb = val(s, "caption", "text"), s.get("label"), val(s, "zoom", "box")
        c0 = resolve(at(s, "caption"), pulse, a, f["b"] - a, a if role == "recap" else min(pulse.after(a + .1), a + .7)) if cap else a
        zcrop = None
        if zb:
            zc = widen(zb, ar)
            if vp[2] / zc[2] > MAX_ZOOM_SCALE:
                k = vp[2] / MAX_ZOOM_SCALE
                if k < full[2]: zc = [zc[0] - (k - zc[2]) / 2, zc[1] - (k / ar - zc[3]) / 2, k, k / ar]
                notes.append(f"{w}: zoom reduced, the screenshot is too small to enlarge further")
            if zc[2] >= full[2]: zc = None; notes.append(f"{w}: zoom ignored, it would not enlarge anything")
            else: zcrop = inside(zc, full)
        # the picture before was zoomed to the same place: stay there instead of zooming once more
        x["_view"] = zcrop
        if zcrop and not lab and at(s, "zoom") == "auto" and x["i"] and out[x["i"] - 1].get("_view") == zcrop and out[x["i"] - 1]["viewport"] == x["viewport"]: x["crop"] = full = zcrop; zcrop = None
        # caption -> zoom -> label, each on a beat
        t = pulse.after(c0 + read_time(cap) + .3) if cap else pulse.nth(a, 2)
        z0 = resolve(at(s, "zoom"), pulse, a, f["b"] - a, t if lab or not cap else pulse.nth(c0, 2)) if zcrop else None
        l0 = None
        if lab:
            l0 = resolve(at(s, "label"), pulse, a, f["b"] - a, pulse.after((z0 + ZOOM / FPS + .05) if zcrop else t))
            if zcrop and z0 < l0 < z0 + ZOOM / FPS - .02: fail(f"{w}: the label appears while the zoom is still moving")
            if T(l0) + read_time(lab["text"]) * FPS + 12 > gone:
                if at(s, "label") != "auto" or not cap: 
                    if at(s, "label") != "auto": fail(f"{w}: the label set by hand is up too briefly to read")
                notes.append(f"{w}: zoom and label left out, only {f['b'] - a:.1f} s"); lab = zcrop = None
        if zcrop and T(z0) + ZOOM + 6 > gone:
            notes.append(f"{w}: zoom left out, only {f['b'] - a:.1f} s"); zcrop = None
        if zcrop: x["zoom"] = dict(start=T(z0), end=T(z0) + ZOOM, crop=zcrop)
        if cap:
            c1 = T(l0) if lab else gone
            if (c1 - T(c0)) / FPS < read_time(cap) - .1: fail(f"{w}: the caption is up too briefly to read")
            add("caption", dict(text=str(cap), layout=layout), T(c0), c1, "rise", "text")
        view = zcrop or full; k = vp[2] / view[2]
        put = lambda b: [vp[0] + (b[0] - view[0]) * k, vp[1] + (b[1] - view[1]) * k, b[2] * k, b[3] * k]
        if lab:
            q = put(lab["target"]); eps = 1
            if q[0] < vp[0] - eps or q[1] < vp[1] - eps or q[0] + q[2] > vp[0] + vp[2] + eps or q[1] + q[3] > vp[1] + vp[3] + eps: fail(f"{w}: the label's target is outside the zoomed area")
            d = dict(text=str(lab["text"]), target=[round(v) for v in q], layout=layout)
            if s.get("spotlight"): x["spotlight"] = dict(start=T(l0), end=gone, box=q)
            add("label", d, T(l0), gone, "rise", "box"); add("label", d, T(l0) + 3, gone, "line", "line"); add("label", d, T(l0) + 7, gone, "fade", "mark")
        if s.get("stamp"):
            q = max(c0 + (read_time(cap) if cap else 0) + STAMP_AFTER, z0 + ZOOM / FPS if zcrop else 0); q = resolve(s["stamp"].get("at"), pulse, a, f["b"] - a, pulse.strongest(q, max(q, B / FPS - STAMP_STAYS)))
            add("stamp", dict(text=str(s["stamp"]["text"]), good=bool(s["stamp"].get("good")), box=[round(v) for v in vp]), T(q), B + 1, "slam", "text")
        if s.get("tap"):
            tp = s["tap"]["target"]; lit = T(resolve(s["tap"].get("at"), pulse, a, f["b"] - a, a if role == "tap" and f["first"] else pulse.nth(l0, 2) if lab else pulse.nth(a, 3)))
            v2 = full if not zcrop or lit < x["zoom"]["start"] else zcrop; k2 = vp[2] / v2[2]
            if zcrop and x["zoom"]["start"] <= lit + TAP and lit < x["zoom"]["end"]: fail(f"{w}: the tap happens while the zoom is moving")
            x["tap"] = dict(start=lit, x=vp[0] + (tp[0] + tp[2] / 2 - v2[0]) * k2, y=vp[1] + (tp[1] + tp[3] / 2 - v2[1]) * k2)
        x["drift"] = not zcrop and not lab and not s.get("tap")
    for x in out: x.pop("_view", None)
    n = frame(end); out[-1]["end"] = n
    return dict(music=m["id"], excerpt=slots["excerpt"], fade_audio=slots["ending"] == "faded", frames=n, layout=layout, snow=bool((story.get("video") or {}).get("snow")), shots=out, notes=notes,
                cues=[dict(name=x["name"], frame=frame(x["t"]), t=x["t"], precision=x["precision"], why=x["why"]) for x in sl])

def logo(p):
    f = p.dir / "assets" / "logo.png"; return str(f) if f.is_file() else ""

def go():
    p = Project(); p.logo = logo(p)
    t = compile_story(load(p.path("music.json")), load(p.path("slots.json")), p.story(), p); save(p.path("timeline.json"), t)
    print(f"compile: {t['frames']} frames, {len(t['shots'])} shots")
    for n in t["notes"]: print("  note:", n)
if __name__ == "__main__": main(go)
