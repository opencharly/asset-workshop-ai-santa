#!/bin/bash
# Run in the workshop's Linux (test/santas-workshop.mjs does): every way to the graphics card ends at the card, none on the processor.
bad=0
card() { if [ -n "$2" ] && ! grep -qiE 'llvmpipe|softpipe|swiftshader|lavapipe' <<<"$2"; then echo "graphics card: $1: $2"; else echo "PROCESSOR: $1: ${2:-nothing}"; bad=1; fi; }
gl=$(eglinfo -B -p wayland 2>/dev/null)
card "OpenGL ES, through WebGL" "$(sed -n 's/^OpenGL ES profile renderer: //p' <<<"$gl" | head -1)"
card "OpenGL, through WebGL" "$(sed -n 's/^OpenGL compatibility profile renderer: //p' <<<"$gl" | head -1)"
card "Vulkan, through WebGPU" "$(vulkaninfo --summary 2>/dev/null | sed -n 's/.*deviceName *= //p' | head -1)"
card "GTK's windows" "$(python3 - <<'P' 2>/dev/null
import ctypes as C
gtk, gdk = C.CDLL("libgtk-3.so.0"), C.CDLL("libgdk-3.so.0")
gtk.gtk_init(None, None); gtk.gtk_window_new.restype = gtk.gtk_widget_get_window.restype = gdk.gdk_window_create_gl_context.restype = C.c_void_p
w = C.c_void_p(gtk.gtk_window_new(0)); gtk.gtk_widget_realize(w)
c = C.c_void_p(gdk.gdk_window_create_gl_context(C.c_void_p(gtk.gtk_widget_get_window(w)), None))
if c and gdk.gdk_gl_context_realize(c, None):
    gdk.gdk_gl_context_make_current(c); s = C.CDLL("libGLESv2.so.2").glGetString; s.restype = C.c_char_p; print(s(0x1F01).decode())
P
)"
while read -r name size vram; do
	if [ "$size" = "$vram" ]; then echo "graphics card: Ollama's model $name, all $((size / 1000000)) MB"; else echo "PROCESSOR: Ollama's model $name: $vram of $size bytes on the card"; bad=1; fi
done < <(curl -s http://127.0.0.1:11434/api/ps | python3 -c 'import json,sys; [print(m["name"], m["size"], m["size_vram"]) for m in json.load(sys.stdin)["models"]]')
exit $bad
