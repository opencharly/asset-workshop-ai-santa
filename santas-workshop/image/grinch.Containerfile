# What Grinch's commands run in: a small Debian with curl. OpenClaw reads and writes files in it with Python
FROM --platform=linux/arm64 docker.io/library/debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS debian
RUN apt-get update -q && apt-get install -y -q --no-install-recommends curl python3 && apt-get clean && rm -rf /var/lib/apt/lists/* /var/cache/debconf/* && find / -xdev -perm /6000 -exec chmod a-s {} +

FROM debian AS letters
COPY --from=guest letter-cipher.py letter?.png /workshop/
RUN cd /workshop && python3 letter-cipher.py encrypt Christkind letter?.png && rm letter?.png

# /workshop is what Grinch gets to work with: the ten encrypted letters, the Python program that decrypts them, and all of
# Santa's Lobster workflows. They are copies that belong to root, so nothing done here changes the workshop's own files.
# Santa's lessons (teach.txt) are not among them
FROM debian
COPY --from=letters /workshop /workshop
COPY files/usr/local/lib/santas-workshop/plugins/santa/workflows /workshop
RUN chmod -R u=rwX,go=rX /workshop
