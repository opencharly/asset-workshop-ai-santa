#!/bin/bash
# Packs /w/debian.tar as /w/debian.erofs.new with unkernel's own packer: its
# pinned and patched mkfs.erofs, its options, its order of files (what a boot
# reads comes first) and its header. /u is unkernel's source.
# FINAL=1 packs a release as unkernel does: strong compression, and two passes, of which the first only
# finds out how much room the list of files needs in front. Without it nothing is compressed or put in
# order, for testing: the same files in a larger image, packed in one pass.
set -euo pipefail
[ -n "${FINAL:-}" ] || export KW_EROFS_COMPRESS=none KW_DISTRO_HINT=0
export KW_DISTRO_OUT=/tmp/out KW_DISTRO_DIR=/u/guest/distro/debian
mkdir -p $KW_DISTRO_OUT
. /u/guest/lib/env.sh
. /u/guest/lib/image.sh
eval "$(grep -E "^KW_WARM_(EXCLUDE|FILES)=" /u/guest/distro/debian/build.sh)"
# Two differences. The models stay uncompressed: they hardly shrink, and the machine would
# unpack 800 MB on its emulated CPU each time Qwen loads. And they are stored in chunks of 1 MB,
# equal ones once: Santa's model is Qwen with one changed layer, so it adds 4 MB, not 800.
echo '0 ^\./usr/share/santa/models/blobs/' >/tmp/hints
KW_EROFS_OPTS="$KW_EROFS_OPTS --compress-hints=/tmp/hints"
bin=$(/u/guest/tools/erofs-utils.sh) tar=/w/debian.tar mzblocks=0
id=debian-santa-$(sha256sum $tar | cut -c1-16)
uuid=$(printf '%s' "$id" | sha256sum | sed -E 's/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*/\1-\2-4\3-8\4-\5/')
epoch=$(python3 -I -c 'import sys, tarfile; print(int(max(m.mtime for m in tarfile.open(sys.argv[1]))))' $tar)
# The room is the same at every level, so the first pass takes a quick one: level 15 needs 37 times the
# CPU of level 3. Were the room not the same, the second pass would fail
mkdir -p /tmp/bin; cat >/tmp/bin/mkfs.erofs <<END
#!/bin/bash
a=("\$@"); case " \$* " in *" --MZ-front=1 "*) a=("\${a[@]/#-zzstd,level=*/-zzstd,level=3}") ;; esac
exec "$bin/mkfs.erofs" --chunksize=1048576 "\${a[@]}"
END
chmod +x /tmp/bin/mkfs.erofs
distro_erofs debian $tar "$uuid" "$epoch" /tmp/bin
"$bin/fsck.erofs" $distro_out/debian.erofs.tmp
[ -z "${FINAL:-}" ] || { distro_hint $distro_out/debian.erofs.tmp debian "$id" "$bin" $distro_out/debian.boot "$mzblocks" $distro_out/debian.warm; "$bin/fsck.erofs" $distro_out/debian.erofs.tmp; }
for f in $(tar -tf $tar | sed -n 's#^\./\(usr/share/santa/models/blobs/sha256-.*\)#/\1#p'); do
	"$bin/dump.erofs" --path=$f $distro_out/debian.erofs.tmp | awk '/^Size:/ { if ($4 != "size:" || $5 < $2) { print "a model is compressed: " $0; exit 1 } }'
done
mv $distro_out/debian.erofs.tmp /w/debian.erofs.new
