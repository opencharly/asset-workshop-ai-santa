# Sourced by santas-workshop/build.sh page: unkernel's own page and kernel,
# with our apps (santa/) and the few lines of page.patch that add them.
u=$WORK/unkernel r=$WORK/release
kernel
node "$here/inputs.mjs" "$WORK" # the page serves the training program; the image step fetches it only when it builds its programs again
mkdir -p "$r" "$WORK/gl" "$WORK/vk"
(cd "$r"; while read -r sum name; do
	echo "$sum  $name" | sha256sum -c --quiet 2>/dev/null || curl -fsSLo "$name" "https://github.com/pithings/unkernel/releases/download/$UNKERNEL_RELEASE/$name"
	echo "$sum  $name" | sha256sum -c --quiet; done <"$here/page/release.txt")
cp "$r"/virgl.* "$WORK/gl/"; cp "$r/kwvk-naga.wasm" "$WORK/vk/"
git -C "$u" checkout -q -- web; rm -rf "$u/web/src/santa"
git -C "$u" apply "$here/page/page.patch"; cp -r "$here/page/santa" "$u/web/src/santa"
# With its hash the image is the same one at any address, so that the suspended machine starts at any port
echo "export const IMAGE_SHA256 = \"$(sha256sum "$WORK/distros/debian.erofs" | cut -d' ' -f1)\";" >"$u/web/src/santa/image.ts"
(cd "$u" && pnpm install --frozen-lockfile --silent && node_modules/.bin/tsc --noEmit -p web && KW_KERNEL="$WORK/kernel/unkernel.wasm" KW_DISTROS="$WORK/distros" KW_IMAGE_NAME="$(cat "$WORK/name")" KW_GL="$WORK/gl" KW_VK="$WORK/vk" KW_WISP=/wisp/ pnpm build:web)
rm -rf "$WORK/page"; mkdir -p "$WORK/page"; cp -r --reflink=auto "$u/web/.output/public/." "$WORK/page/"
cp "$here/page/workshop-wallpaper.webp" "$WORK/page/santa-workshop.webp"
find "$WORK/page" -name '*.br' -o -name '*.gz' -not -name '*.wasm.gz' -o -name '*.zst' | xargs -r rm
# index.html is the one page unkernel's own server makes; ours serves files only
PORT=2417 HOST=127.0.0.1 node "$u/web/.output/server/index.mjs" >/dev/null & page=$!
curl -fsS --retry 20 --retry-connrefused --retry-delay 1 -o "$WORK/page/index.html" http://127.0.0.1:2417/; kill $page
grep -q '<script' "$WORK/page/index.html"
mkdir -p "$WORK/page/programs"; cp "$WORK"/dl/programs/santa_train* "$WORK/page/programs/"
du -sh "$WORK/page"; ls -l "$WORK/page/distros"
