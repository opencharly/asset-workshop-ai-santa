#!/usr/bin/env bash
# Downloads an example recording from the Internet Archive to assets/ and checks that it is the expected file.
# Prokofiev, Peter and the Wolf, op. 67, track 14, without narration: New York Philharmonic, Leonard Bernstein, 1960.
set -euo pipefail; cd "$(dirname "$0")"
url="https://archive.org/download/ProkofievPeterAndTheWolfSuitebernstein/14Prokofiev_PeterTheWolfOp.67-AllegroPocoMenoMossoModerato.mp3"
sum=a14f69bb5b9d7f1ab2c667ab942bf23ccf24a173e9cd11d049c11da4627ce732
out=assets/peter-and-the-wolf.mp3
check() { echo "$sum  $1" | sha256sum --check --status 2>/dev/null; }
command -v curl >/dev/null || { echo "STOP: curl is missing. On Debian or Ubuntu: sudo apt install curl"; exit 1; }
if [ -f "$out" ] && check "$out"; then echo "Already there: $out"; exit 0; fi
if [ -e "$out" ]; then echo "STOP: $out exists but is another file. Move it away first."; exit 1; fi
trap 'rm -f "$out.part"' EXIT
curl --fail --location --retry 3 --silent --show-error --output "$out.part" "$url" || { echo "STOP: the download failed. Try again later, or save it by hand from https://archive.org/details/ProkofievPeterAndTheWolfSuitebernstein"; exit 1; }
check "$out.part" || { echo "STOP: the downloaded file is not the expected one, so it was deleted."; exit 1; }
mv "$out.part" "$out"
echo "Saved: $out"
