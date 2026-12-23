"""Joins the shots without re-encoding and adds the music."""
import subprocess
from common import *
def go():
    p = Project(); t = load(p.path("timeline.json")); a, b = t["excerpt"]; n = t["frames"] / FPS
    lst = p.path("concat.txt"); lst.write_text("".join(f"file '{f}'\n" for f in load(p.path(f"shots_{p.quality}.json"))))
    af = f"atrim=start={a}:duration={n},asetpts=PTS-STARTPTS" + (",afade=t=in:d=0.02" if a > 0 else "") + (f",afade=t=out:st={n - 2}:d=2" if t["fade_audio"] else "") + f",apad=whole_dur={n}"
    out = p.path("video.mp4" if p.quality == "final" else "preview.mp4"); tmp = out.with_name("tmp_" + out.name)
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-i", str(p.path("music.wav")), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-movflags", "+faststart", str(tmp)], capture_output=True, text=True)
    if r.returncode: fail("ffmpeg could not join the video: " + r.stderr[-300:])
    tmp.rename(out); print(f"mux: {out} ({out.stat().st_size / 1e6:.1f} MB)")
if __name__ == "__main__": main(go)
