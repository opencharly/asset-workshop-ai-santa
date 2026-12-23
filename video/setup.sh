#!/usr/bin/env bash
# Installs what this project needs into .venv, or only checks with --check. Never uses sudo.
set -u; cd "$(dirname "$0")"; ok=1
say() { printf '  %-10s %s\n' "$1" "$2"; }
echo "System tools (install these yourself):"
if python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then say python3 "$(python3 -V)"; else say python3 "MISSING, 3.11 or newer is needed"; ok=0; fi
if command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null; then
  if ffmpeg -v error -encoders 2>/dev/null | grep -q libx264; then say ffmpeg "found, with H.264"; else say ffmpeg "found, but WITHOUT libx264"; ok=0; fi
else say ffmpeg "MISSING"; ok=0; fi
if command -v make >/dev/null; then say make found; else say make MISSING; ok=0; fi
if command -v claude >/dev/null; then say claude "found"; else say claude "not found: needed only for /make-video, not for make"; fi
if [ $ok = 0 ]; then echo; echo "On Debian or Ubuntu:  sudo apt install python3 python3-venv ffmpeg make"; echo "On Fedora:            sudo dnf install python3 make, and ffmpeg from RPM Fusion"; exit 1; fi
if [ "${1:-}" != --check ]; then
  echo "Python packages and Chromium (installed here, into .venv and the Playwright cache):"
  [ -x .venv/bin/python ] || python3 -m venv .venv || { echo "STOP: could not create .venv. On Debian or Ubuntu: sudo apt install python3-venv"; exit 1; }
  .venv/bin/python -m pip install -q --upgrade pip && .venv/bin/python -m pip install -q -r requirements.txt || { echo "STOP: the Python packages could not be installed"; exit 1; }
  .venv/bin/python -m playwright install chromium-headless-shell || { echo "STOP: Chromium could not be downloaded"; exit 1; }
fi
PY=python3; [ -x .venv/bin/python ] && PY=.venv/bin/python
$PY - <<'P' || { echo "STOP: run 'make setup'. If only Chromium fails, it lacks system libraries: sudo $PY -m playwright install-deps chromium"; exit 1; }
import cv2, jinja2, librosa, numpy, PIL, scipy, soundfile, yaml
print("  packages   ready")
from playwright.sync_api import sync_playwright
with sync_playwright() as p: b = p.chromium.launch(); print("  chromium  ", b.version); b.close()
P
echo "Ready."
