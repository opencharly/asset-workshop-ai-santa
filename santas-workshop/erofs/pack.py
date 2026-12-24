"""Turns podman's export into the image's tar: drops what podman adds to every
container, and gives back the files the base image had in their place. Also
lists the files' checksums, for check.mjs. unkernel's packer finds the files it
puts first by names that start with "./", which podman leaves out."""
import hashlib, io, sys, tarfile
src, base, dst, sums = sys.argv[1:]
SKIP = {".dockerenv", "run/.containerenv", "etc/hostname", "etc/hosts", "etc/resolv.conf", "etc/mtab"}
with tarfile.open(src, "r|") as i, tarfile.open(dst, "w|", format=tarfile.PAX_FORMAT) as o, open(sums, "w") as s:
    for m in i:
        name = m.name.removeprefix("./").rstrip("/")
        if name in SKIP or name.startswith(("proc/", "sys/", "dev/")):
            continue
        for k in ("path", "linkpath"):  # long names, which would win over the new ones
            m.pax_headers.pop(k, None)
        m.name = f"./{name}"
        if m.islnk():
            m.linkname = "./" + m.linkname.removeprefix("./")
        if m.isreg() and m.size < 64 << 20 and not {"\n", "\\"} & set(name):
            data = i.extractfile(m).read()
            s.write(f"{hashlib.sha256(data).hexdigest()}  {name}\n")
            o.addfile(m, io.BytesIO(data))
        else:
            o.addfile(m, i.extractfile(m) if m.isreg() else None)
    with tarfile.open(base, "r|") as b:
        for m in b:
            name = m.name.removeprefix("./").rstrip("/")
            if name in SKIP:
                m.name = f"./{name}"
                o.addfile(m, b.extractfile(m))
