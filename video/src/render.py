"""timeline.json + PNGs -> one MP4 per shot. A frame depends only on its number, so nothing can drift."""
import subprocess, time
from multiprocessing import Pool
import cv2, numpy as np
from common import *
cv2.setNumThreads(1)
VERSION = sha(Path(__file__).read_bytes())
FF = ["-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-threads", "1", "-video_track_timescale", "30000"]
Q = {"final": (1.0, ["-crf", "18", "-preset", "veryfast"]), "preview": (.5, ["-crf", "25", "-preset", "ultrafast"])}

class Renderer:
    def __init__(self, p, k=1.0):
        self.p, self.k = p, k; self.t = load(p.path("timeline.json")); self.l = load(p.path("layers.json")); self.cache = {}
        self.W, self.H = int(W * k), int(H * k); self.bg = tuple(self.l["theme"]["--bg"]); self.surface = tuple(self.l["theme"]["--surface"])
    def canvas(self, n):
        c = np.empty((self.H, self.W, 3), np.uint8); c[:] = self.bg
        if self.t.get("snow"): self.snow(c, n)
        return c
    def snow(self, c, n):
        """Flakes behind everything. Where one is depends only on the number of the frame, like all the rest."""
        for x, y, z, w in zip(*self.memo("flakes", lambda: np.random.default_rng(24).random((4, 130)))):
            v = (y + n / FPS * (.03 + .05 * z)) % 1.06 - .03; u = (x + .012 * math.sin(n / FPS * (.4 + w) + 6.28 * w)) % 1; q = .12 + .3 * z
            cv2.circle(c, (int(u * self.W * 16), int(v * self.H * 16)), int((1.5 + 3.5 * z) * self.k * 16), tuple(int(b + (255 - b) * q) for b in self.bg), -1, cv2.LINE_AA, 4)
    def memo(self, key, make):
        if key not in self.cache: self.cache[key] = make()
        return self.cache[key]
    def part(self, key, layer):
        def make():
            q = self.l["parts"][key][layer]; im = cv2.cvtColor(cv2.imread(str(self.p.layers / q["file"]), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32)
            im[..., :3] *= im[..., 3:] / 255
            if self.k != 1:
                x0, y0 = int(q["x"] * self.k), int(q["y"] * self.k); im = cv2.copyMakeBorder(im, int(q["y"] - y0 / self.k), 2, int(q["x"] - x0 / self.k), 2, cv2.BORDER_CONSTANT)
                im = cv2.resize(im, (max(1, round(im.shape[1] * self.k)), max(1, round(im.shape[0] * self.k))), interpolation=cv2.INTER_AREA)
                return im, x0, y0
            return im, q["x"], q["y"]
        return self.memo((key, layer), make)
    def blend(self, c, im, x, y, a=1.0):
        """premultiplied RGBA patch over the canvas; sub-pixel positions through a small shift"""
        if a <= 0: return
        fx, fy = x - math.floor(x), y - math.floor(y); x, y = math.floor(x), math.floor(y)
        if fx > .01 or fy > .01: im = cv2.warpAffine(im, np.float32([[1, 0, fx], [0, 1, fy]]), (im.shape[1] + 1, im.shape[0] + 1))
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + im.shape[1], self.W), min(y + im.shape[0], self.H)
        if x1 <= x0 or y1 <= y0: return
        s = im[y0 - y:y1 - y, x0 - x:x1 - x]; r = c[y0:y1, x0:x1]
        r[:] = np.clip(s[..., :3] * a + r * (1 - s[..., 3:] * (a / 255)) + .5, 0, 255).astype(np.uint8)
    def level(self, screen, scale):
        """a copy already reduced towards the needed size, so that small text doesn't shimmer"""
        base = self.memo(("img", screen), lambda: cv2.cvtColor(cv2.imread(str(self.p.screen(screen))), cv2.COLOR_BGR2RGB))
        n = 0 if scale >= 1 else int(math.floor(math.log(scale) / math.log(.84)))
        if n <= 0: return base, 1., 1.
        im = self.memo(("img", screen, n), lambda: cv2.resize(base, (round(base.shape[1] * .84 ** n), round(base.shape[0] * .84 ** n)), interpolation=cv2.INTER_AREA))
        return im, im.shape[1] / base.shape[1], im.shape[0] / base.shape[0]
    def mask(self, w, h, r):
        def make():
            m = np.zeros((h * 4, w * 4), np.uint8); R = int(r * 4)
            cv2.rectangle(m, (R, 0), (w * 4 - R - 1, h * 4), 255, -1); cv2.rectangle(m, (0, R), (w * 4, h * 4 - R - 1), 255, -1)
            for x in (R, w * 4 - R - 1):
                for y in (R, h * 4 - R - 1): cv2.circle(m, (x, y), R, 255, -1)
            return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)[..., None].astype(np.float32) / 255
        return self.memo(("mask", w, h, r), make)
    def crop(self, s, n):
        c = s["crop"]
        if "zoom" in s:
            q = ease((n - s["zoom"]["start"]) / ZOOM); z = s["zoom"]["crop"]; return [a + (b - a) * q for a, b in zip(c, z)]
        if s.get("drift"):
            f = 1 + .03 * min(1, max(0, (n - s["start"]) / max(1, s["end"] - s["start"]))); return [c[0] + c[2] * (1 - 1 / f) / 2, c[1] + c[3] * (1 - 1 / f) / 2, c[2] / f, c[3] / f]
        return c
    def shot(self, i, n):
        """shot i as it looks on frame n, without its move to the next shot"""
        s, l, k = self.t["shots"][i], self.l["shots"][i], self.k; c = self.canvas(n)
        if s["kind"] == "screen":
            im, x, y = self.part(l["frame"], "frame"); self.blend(c, im, x, y)
            vx, vy, vw, vh = (round(v * k) for v in s["viewport"]); cr = self.crop(s, n); sc = vw / cr[2]
            im, lx, ly = self.level(s["screen"], sc); ax, ay = sc / lx, sc / ly
            M = np.float64([[ax, 0, -cr[0] * sc + .5 * ax - .5], [0, ay, -cr[1] * sc + .5 * ay - .5]])
            v = cv2.warpAffine(im, M, (vw, vh), flags=cv2.INTER_CUBIC if sc > 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=self.surface)
            if "spotlight" in s:
                q = s["spotlight"]; a = ease_out((n - q["start"]) / TEXT_IN) * (1 - ease_out((n - q["end"] + TEXT_OUT) / TEXT_OUT)) * .55
                if a > 0:
                    b = [q["box"][0] * k - vx - 8 * k, q["box"][1] * k - vy - 8 * k, q["box"][2] * k + 16 * k, q["box"][3] * k + 16 * k]; keep = v.copy(); v = cv2.convertScaleAbs(v, alpha=1 - a)
                    x0, y0, x1, y1 = max(0, round(b[0])), max(0, round(b[1])), min(vw, round(b[0] + b[2])), min(vh, round(b[1] + b[3])); v[y0:y1, x0:x1] = keep[y0:y1, x0:x1]
            m = self.mask(vw, vh, s["radius"] * k); r = c[vy:vy + vh, vx:vx + vw]; r[:] = (v * m + r * (1 - m) + .5).astype(np.uint8)
        for e, key in zip(s["elements"], l["elements"]):
            if n < e["start"] or n >= e["end"] or e["layer"] not in self.l["parts"][key]: continue
            im, x, y = self.part(key, e["layer"]); q = (n - e["start"] + 1) / TEXT_IN; a = ease_out(q); dy = 0
            if e["end"] < s["end"]: a *= min(1, (e["end"] - n) / TEXT_OUT)
            if e["anim"] == "rise": dy = 24 * k * (1 - ease_out(q))
            if e["anim"] == "line":
                a = min(1, (e["end"] - n) / TEXT_OUT) if e["end"] < s["end"] else 1; im = im[:, :max(1, int(im.shape[1] * ease_out((n - e["start"] + 1) / 6)))]
            if e["anim"] == "slam":                                      # large at first and there at once: the hit is on this frame
                q = ease_out((n - e["start"] + 1) / SLAM); z = 1.7 - .7 * q; a = min(1, .55 + q); cx, cy = x + im.shape[1] / 2, y + im.shape[0] / 2
                if z > 1.001: im = cv2.resize(im, None, fx=z, fy=z, interpolation=cv2.INTER_LINEAR); x, y = cx - im.shape[1] / 2, cy - im.shape[0] / 2
            self.blend(c, im, x, y + dy, a)
        if "tap" in s and 0 <= n - s["tap"]["start"] < TAP:
            q = (n - s["tap"]["start"]) / TAP; im, _, _ = self.part(l["ring"], "ring"); z = .6 + .8 * ease_out(q); im = cv2.resize(im, None, fx=z, fy=z, interpolation=cv2.INTER_LINEAR)
            self.blend(c, im, s["tap"]["x"] * k - im.shape[1] / 2, s["tap"]["y"] * k - im.shape[0] / 2, 1 - q ** 2)
        return c
    def shift(self, c, dx): return cv2.warpAffine(c, np.float32([[1, 0, dx], [0, 1, 0]]), (self.W, self.H), borderMode=cv2.BORDER_CONSTANT, borderValue=self.bg)
    def frame(self, i, n):
        s = self.t["shots"][i]; a = self.shot(i, n); x = s["exit"]; left = s["end"] - n
        if x["frames"] == 0 or left > x["frames"]: return a
        q = ease(1 - left / x["frames"]) if x["type"] != "end" else 1 - (left - 1) / x["frames"]
        if x["type"] == "end": return cv2.addWeighted(a, 1 - q, self.canvas(n), q, 0)
        b = self.memo(("next", i), lambda: self.shot(i + 1, s["end"]))
        if x["type"] == "slide": d = 120 * self.k; a, b = self.shift(a, -d * q), self.shift(b, d * (1 - q))
        return cv2.addWeighted(a, 1 - q, b, q, 0)
    def find(self, n): return next(i for i, s in enumerate(self.t["shots"]) if s["start"] <= n < s["end"])

def shot_hash(r, i, quality):
    sh, la = r.t["shots"], r.l["shots"]; files = {s["screen"] for s in sh[i:i + 2] if s["kind"] == "screen"}
    nxt = None
    if i + 1 < len(sh) and sh[i]["exit"]["frames"]:                # only what is visible on the first frame of the next shot
        s = sh[i + 1]; nxt = [s["kind"], s.get("screen"), s.get("viewport"), s.get("crop"), [(k, e["start"] - s["start"]) for e, k in zip(s["elements"], la[i + 1]["elements"]) if e["start"] <= s["start"]], "tap" in s and s["tap"]["start"] - s["start"]]
    rel = json.loads(json.dumps(sh[i])); o = rel["start"]
    def move(d):                                                     # times relative to the shot, so moving a shot doesn't redraw it
        for k, v in d.items():
            if k in ("start", "end") and isinstance(v, int): d[k] = v - o
            elif isinstance(v, dict): move(v)
            elif isinstance(v, list): [move(z) for z in v if isinstance(z, dict)]
    move(rel); [rel.pop(k) for k in ("i", "name", "cue")]
    return sha(json.dumps([VERSION, quality, rel, la[i], nxt, r.t.get("snow") and o, r.l["theme"], [sha(r.p.screen(f).read_bytes()) for f in sorted(files)]], sort_keys=True).encode())

def work(a):
    p, quality, i, out = a; k, opt = Q[quality]; r = Renderer(p, k); s = r.t["shots"][i]; tmp = out.with_name("tmp_" + out.name)
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{r.W}x{r.H}", "-r", str(FPS), "-i", "-", *FF, *opt, str(tmp)], stdin=subprocess.PIPE)
    try:
        for n in range(s["start"], s["end"]): ff.stdin.write(r.frame(i, n).tobytes())
        ff.stdin.close()
    except BrokenPipeError: pass
    if ff.wait(): raise RuntimeError(f"ffmpeg failed on shot {i}")
    tmp.rename(out); return i

def go():
    p = Project(); r = Renderer(p); d = p.dir / "build" / "shots"; d.mkdir(exist_ok=True); t0 = time.time(); jobs, files = [], []
    for i, s in enumerate(r.t["shots"]):
        f = d / f"{shot_hash(r, i, p.quality)}.mp4"; files.append(str(f))
        if not f.exists() and f not in [j[3] for j in jobs]: jobs.append((p, p.quality, i, f))
    jobs.sort(key=lambda j: r.t["shots"][j[2]]["start"] - r.t["shots"][j[2]]["end"])
    with Pool(max(1, min(os.cpu_count() or 1, len(jobs) or 1))) as pool:
        for _ in pool.imap_unordered(work, jobs): pass
    save(p.path(f"shots_{p.quality}.json"), files)
    print(f"render: {len(jobs)} shots drawn, {len(files) - len(jobs)} reused, {time.time() - t0:.0f} s")
if __name__ == "__main__": main(go)
