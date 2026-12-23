// Does this computer have internet? A name alone proves nothing: it can be answered from memory without a network.
export const online = process.env.NET !== "0" && await fetch("http://deb.debian.org/debian/", { method: "HEAD", signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false);
