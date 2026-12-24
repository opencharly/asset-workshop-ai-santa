"""One full-size image per shot, at the moment with the most on screen, plus an overview."""
import cv2, numpy as np
from common import *
from render import Renderer
def go():
    p = Project(); r = Renderer(p); d = p.path("stills"); d.mkdir(exist_ok=True); [f.unlink() for f in d.glob("*.jpg")]; small = []
    def busy(s, n): return sum(e["start"] + TEXT_IN <= n < e["end"] - TEXT_OUT for e in s["elements"]) + ("zoom" in s and n >= s["zoom"]["end"]) + (.5 if "tap" in s and n == s["tap"]["start"] + 4 else 0)
    for i, s in enumerate(r.t["shots"]):
        last = s["end"] - s["exit"]["frames"] - 1; pts = {s["start"] + 4, (s["start"] + last) // 2, last - TEXT_OUT - 1} | {e["start"] + TEXT_IN + 1 for e in s["elements"]}
        caps = [e for e in s["elements"] if e["template"] == "caption"]; labs = [e for e in s["elements"] if e["template"] == "label"]
        views = [max(sorted(x for x in pts if s["start"] <= x <= last), key=lambda n: busy(s, n))]
        if caps and labs: views = [min(caps[0]["start"] + 12, last)] + views
        for k, n in enumerate(views):
            im = cv2.cvtColor(r.shot(i, n), cv2.COLOR_RGB2BGR); f = d / f"{i + 1:02d}{'ab'[k] if len(views) > 1 else ''}_{s['name']}.jpg"; cv2.imwrite(str(f), im, [1, 92])
            q = cv2.resize(im, (480, 270), interpolation=cv2.INTER_AREA); cv2.putText(q, f"{f.stem}  {n // 1800}:{n / 30 % 60:04.1f}", (8, 13), 0, .4, (200, 200, 200), 1, cv2.LINE_AA); small.append(q)
    while len(small) % 4: small.append(np.zeros_like(small[0]))
    cv2.imwrite(str(d / "overview.jpg"), np.vstack([np.hstack(small[i:i + 4]) for i in range(0, len(small), 4)]), [1, 90]); print(f"stills: {d}")
if __name__ == "__main__": main(go)
