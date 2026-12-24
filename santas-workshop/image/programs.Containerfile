# The big, slow part of the workshop's one Debian image, built only when it changes (santas-workshop/build.sh):
# unkernel's own Debian (base.tar) plus the programs and the models. image/Containerfile adds the rest.
FROM --platform=linux/arm64 localhost/santas-workshop-base
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
  libegl1 libegl-mesa0 libgles2 libgl1-mesa-dri libvulkan1 fonts-dejavu-core fonts-noto-color-emoji fontconfig dbus-daemon \
  thunar l3afpad ristretto tumbler adwaita-icon-theme librsvg2-common gsettings-desktop-schemas wl-clipboard mesa-utils vulkan-tools xdg-utils \
  git python3 libgomp1 libssl3t64 zstd curl ca-certificates \
  podman crun netavark aardvark-dns passt uidmap catatonit openssh-client

# Grinch's sandbox: OpenShell, and the images it starts, in a store that rootless Podman reads as it is.
# All of it belongs to "user", who is root in a container
COPY work/openshell.deb work/containers.tar /tmp/
RUN apt-get install -y --no-install-recommends /tmp/openshell.deb && rm /tmp/openshell.deb /usr/lib/openshell/vm-kernel && \
  mkdir -p /usr/share/openshell/images && tar -xf /tmp/containers.tar -C /usr/share/openshell/images --no-same-owner && chown -hR 1000:1000 /usr/share/openshell/images && rm /tmp/containers.tar && openshell --version && openshelld --version

# OpenClaw: Node, and the gateway with its page from the npm package
COPY work/node /opt/node
COPY work/openclaw /opt/openclaw
RUN /opt/node/bin/node /opt/openclaw/node_modules/openclaw/openclaw.mjs --version
# OpenClaw's page starts over when it is not up after 12 s, which is too short on an emulated CPU
RUN cd /opt/openclaw/node_modules/openclaw/dist/control-ui && sed -i 's/mount-timeout-ms="12000"/mount-timeout-ms="120000"/' index.html && grep -q 'mount-timeout-ms="120000"' index.html

# The page drops its connection when the gateway needs more than 15 s for a sign of life, and then loads
# everything again. Just after waking up it does need that long: the clock jumps, and Qwen is loading
RUN cd /opt/openclaw/node_modules/openclaw/dist/control-ui/assets && sed -Ei 's/(,[A-Za-z_$]+=)1e4(,[A-Za-z_$]+=8e3,)/\16e4\2/' control-ui-connection-*.js && grep -qE '=6e4,[A-Za-z_$]+=8e3,' control-ui-connection-*.js && gzip -kf9 control-ui-connection-*.js

# After every start the gateway runs a second OpenClaw that looks for plugin updates. Here it would find none,
# takes 5 minutes of processor time and 300 MB, and has no setting
RUN cd /opt/openclaw/node_modules/openclaw/dist && sed -i 's/function schedulePluginMaintenance(e){/&return;/' gateway-trial-*.mjs && grep -q 'schedulePluginMaintenance(e){return;' gateway-trial-*.mjs

# The workshop: two engines for Ollama, the lessons, Qwen as Ollama's model "qwen", and "santa":
# The models belong to the user: Ollama renews the date of a file that a new model reuses, which only its owner may do.
# Qwen with what it learned in the workshop (guest/adapter.bin, made by the workflow model-train)
COPY work/santa /usr/share/santa
# Qwen's own template thinks only when it is asked to, but Ollama asks every time a request does not say no. The thoughts use
# up the answer: a plain request to OpenAI's API came back empty. Without the switch in the template (same length) the models just answer
RUN cd /usr/share/santa && LC_ALL=C sed -i 's/enable_thinking is defined and enable_thinking is true/wants_thinking_ is defined and wants_thinking_ is true/' qwen.gguf && \
  grep -qa 'wants_thinking_ is true' qwen.gguf && ! grep -qa enable_thinking qwen.gguf && cp qwen.gguf santa.gguf && LD_LIBRARY_PATH=gpu/lib/ollama gpu/lib/ollama/model-llama wrap santa.gguf adapter.bin 70 && export OLLAMA_MODELS=$PWD/models OLLAMA_HOST=127.0.0.1:11434 HOME=/tmp && \
  (gpu/bin/ollama serve >/tmp/ollama.log 2>&1 & echo $! >/tmp/pid) && \
  for i in $(seq 300); do curl -fs $OLLAMA_HOST/api/version >/dev/null && break; sleep .2; done && \
  gpu/bin/ollama create qwen -f Modelfile && gpu/bin/ollama create santa -f Modelfile.santa && \
  for m in qwen santa; do set -- $(gpu/bin/ollama show --modelfile $m | sed -n 's/^FROM .*\(sha256-\)/models\/blobs\/\1/p') && cmp $1 $m.gguf && cmp $2 eyes.gguf && ln -sf $1 $m.gguf || exit 1; done && \
  ln -sf $2 eyes.gguf && kill $(cat /tmp/pid) && \
  rm -rf /tmp/* /tmp/.ollama /var/lib/apt/lists/* /var/cache/apt/* && chmod -R a+rX models && chown -R 1000 models
