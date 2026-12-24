# What Grinch's commands run in: a small Debian with curl. OpenClaw reads and writes files in it with Python
FROM --platform=linux/arm64 docker.io/library/debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
RUN apt-get update -q && apt-get install -y -q --no-install-recommends curl python3 && apt-get clean && rm -rf /var/lib/apt/lists/* /var/cache/debconf/* && find / -xdev -perm /6000 -exec chmod a-s {} +
