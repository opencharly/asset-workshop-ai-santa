# The graphics card is reached through WebGL, which has OpenGL ES 3.0 and desktop OpenGL only up to 2.1.
# GTK 3 asks for desktop OpenGL 3.2 unless told, gets none, and then draws on the processor
export GDK_GL="${GDK_GL:-gles}"
# Every program is a Wayland program. unkernel would let them try X11 next, which this workshop does not have
export GDK_BACKEND=wayland QT_QPA_PLATFORM=wayland SDL_VIDEODRIVER=wayland
# GTK looks for the service that screen readers use, which this workshop does not have, and warns at each start
export NO_AT_BRIDGE=1
# one session bus for all programs, started with the first of them (santas-workshop-programs)
export DBUS_SESSION_BUS_ADDRESS=unix:path=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus
