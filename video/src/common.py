"""Shared settings and helpers. No music timing is defined here."""
import hashlib, json, math, os, sys
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent
FPS = 30
W, H = 1920, 1080

# role: (share of video in %, minimum seconds, what it looks for, weight)
ROLES = {
    "problem": (8, 4, {}, 1),
    "intro":   (14, 5, {"rise": 1}, 1),
    "step":    (30, 6, {"hit": 1, "section": 1, "rise": 1}, 1),
    "tension": (4, 2, {"drop": 1, "silence": 1}, 1),
    "tap":     (6, 3, {"after_silence": 1, "hit": .8, "rise": .8}, 2),
    "reveal":  (16, 5, {"rise": 1}, 3),
    "payoff":  (8, 3, {"peak": 1}, 1),
    "recap":   (9, 6, {"drop": 1, "section": 1}, 1),
    "close":   (5, 5, {"fade": 1, "last_hit": 1}, 1),
}
DROP_ORDER = ["recap", "payoff", "tension", "problem"]
SHOT_MIN = {"tension": 2.0, "tap": 2.0, "recap": 1.5}      # seconds, others 3.0
WORD_LIMIT = {"statement": 10, "title": 6, "end": 12, "caption": 8, "label": 4, "sub": 12, "stamp": 2}
MOVE = {"cut": 0, "slide": 12, "fade": 18}                 # frames
ZOOM, TEXT_IN, TEXT_OUT, TAP, FINAL_FADE, SLAM = 24, 9, 6, 15, 60, 6
STAMP_AFTER, STAMP_STAYS = 2.0, 1.5     # seconds: first the picture can be read, then the stamp lands and stays
MAX_ZOOM_SCALE = 1.5

LAYOUT = {
    "desktop": {"normal": (624, 165, 1200, 750), "large": (192, 60, 1536, 960), "column": (96, 165, 464, 750), "radius": 20},
    "wide":    {"normal": (176, 40, 1568, 882), "large": (96, 54, 1728, 972), "column": (176, 942, 1568, 108), "radius": 20},     # 16:9 pictures, the caption below
    "phone":   {"normal": (1200, 90, 415, 900), "large": (729, 40, 462, 1000), "column": (96, 90, 964, 900), "radius": 44},
}

class Stop(Exception):
    """A problem the user can fix. Printed without a traceback."""

def fail(msg): raise Stop(msg)

def main(fn):
    try: fn()
    except Stop as e:
        print(f"STOP: {e}", file=sys.stderr); sys.exit(1)

def frame(sec): return math.floor(sec * FPS + .5)
def words(t): return len(str(t).split())
def read_time(t): return max(1.5, .3 * words(t))
def ease(p): p = min(1, max(0, p)); return 4*p**3 if p < .5 else 1 - (-2*p + 2)**3 / 2
def ease_out(p): p = min(1, max(0, p)); return 1 - (1 - p)**3
def sha(b): return hashlib.sha256(b).hexdigest()[:12]
def save(p, d): Path(p).write_text(json.dumps(d, indent=1))
def load(p): return json.loads(Path(p).read_text())

class Project:
    """Where the files of one video live: PROJECT folder + MP3."""
    def __init__(self, argv=None):
        import argparse
        a = argparse.ArgumentParser()
        a.add_argument("music"); a.add_argument("--project", default=".")
        a.add_argument("--quality", choices=["preview", "final"], default="final")
        a = a.parse_args(argv)
        self.dir, self.music, self.quality = Path(a.project).resolve(), Path(a.music), a.quality
        if not self.music.is_file(): fail(f"music file not found: {self.music}")
        self.id = sha(self.music.read_bytes())
        self.build = self.dir / "build" / self.id
        self.build.mkdir(parents=True, exist_ok=True)
        self.layers = self.dir / "build" / "layers"; self.layers.mkdir(exist_ok=True)
        f = self.dir / "storyboard.yaml"; v = ((yaml.safe_load(f.read_text()) if f.is_file() else None) or {}).get("video") or {}
        self.screens = [self.dir / d for d in [*(v.get("screens") or []), "assets/screens"]]
        self.themes = [d for d in (self.dir / "theme", ROOT / "theme") if d.is_dir()]     # a project's own theme may hold only what differs
    def screen(self, name):
        """The screenshot of this name, from the first folder that has it."""
        return next((d / name for d in self.screens if (d / name).is_file()), self.screens[-1] / name)
    def css(self): return next(d / "theme.css" for d in self.themes if (d / "theme.css").is_file())
    def story(self):
        p = self.dir / "storyboard.yaml"
        if not p.is_file(): fail(f"no scene plan at {p}. Ask Claude Code to run /make-video.")
        return yaml.safe_load(p.read_text())
    def overrides(self):
        p = self.dir / "overrides.yaml"
        d = (yaml.safe_load(p.read_text()) if p.is_file() else None) or {}
        return d.get(self.id) or {}
    def path(self, name): return self.build / name

def shot_min(role): return SHOT_MIN.get(role, 3.0)

def shot_need(role, s):
    """Shortest time in seconds in which a shot can be understood."""
    n = shot_min(role)
    cap = s.get("caption"); cap = cap["text"] if isinstance(cap, dict) else cap
    if cap and role == "recap": n = max(n, read_time(cap) + .5)
    elif cap: n = max(n, .7 + read_time(cap) + .6)
    if s.get("stamp"): n = max(n, (.7 + read_time(cap) if cap else 0) + STAMP_AFTER + STAMP_STAYS)
    if s.get("text"): n = max(n, .3 + read_time(f"{s['text']} {s.get('sub','')}") + .6)
    return n

def scene_need(role, shots):
    p1 = [s for s in shots if s.get("priority", 2) == 1] or shots[:1]
    return max(ROLES[role][1], sum(shot_need(role, s) for s in p1))
