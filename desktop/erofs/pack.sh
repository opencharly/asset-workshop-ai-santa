#!/bin/bash
# Packs /w/debian.tar as /w/debian.erofs.new with unkernel's own packer: its
# pinned and patched mkfs.erofs and its options. /u is unkernel's source.
# FINAL=1 compresses the image as unkernel does. Without it, for testing, it is the same files in a larger image.
# unkernel also puts the files that a start reads in front and lets the browser fetch them in advance. Ours wakes up instead of
# starting, and what it needs then is in the sleeping machine's memory (suspend.mjs): fetching those first would only delay it
set -euo pipefail
[ -n "${FINAL:-}" ] || export KW_EROFS_COMPRESS=none
export KW_DISTRO_HINT=0
export KW_DISTRO_OUT=/tmp/out KW_DISTRO_DIR=/u/guest/distro/debian
mkdir -p $KW_DISTRO_OUT
. /u/guest/lib/env.sh
. /u/guest/lib/image.sh
# Two differences. The models stay uncompressed: they hardly shrink, and the machine would
# unpack 800 MB on its emulated CPU each time Qwen loads. And they are stored in chunks of 1 MB,
# equal ones once: Santa's model is Qwen with one changed layer, so it adds 4 MB, not 800.
echo '0 ^\./usr/share/santa/models/blobs/' >/tmp/hints
KW_EROFS_OPTS="$KW_EROFS_OPTS --compress-hints=/tmp/hints"
bin=$(/u/guest/tools/erofs-utils.sh) tar=/w/debian.tar
id=debian-santa-$(sha256sum $tar | cut -c1-16)
uuid=$(printf '%s' "$id" | sha256sum | sed -E 's/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*/\1-\2-4\3-8\4-\5/')
epoch=$(python3 -I -c 'import sys, tarfile; print(int(max(m.mtime for m in tarfile.open(sys.argv[1]))))' $tar)
mkdir -p /tmp/bin; cat >/tmp/bin/mkfs.erofs <<END
#!/bin/bash
exec "$bin/mkfs.erofs" --chunksize=1048576 "\$@"
END
chmod +x /tmp/bin/mkfs.erofs
distro_erofs debian $tar "$uuid" "$epoch" /tmp/bin
"$bin/fsck.erofs" $distro_out/debian.erofs.tmp
for f in $(tar -tf $tar | sed -n 's#^\./\(usr/share/santa/models/blobs/sha256-.*\)#/\1#p'); do
	"$bin/dump.erofs" --path=$f $distro_out/debian.erofs.tmp | awk '/^Size:/ { if ($4 != "size:" || $5 < $2) { print "a model is compressed: " $0; exit 1 } }'
done
mv $distro_out/debian.erofs.tmp /w/debian.erofs.new
