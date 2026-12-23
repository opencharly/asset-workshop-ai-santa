# The graphics card is reached through WebGL, which has OpenGL ES 3.0 and desktop OpenGL only up to 2.1.
# GTK 3 asks for desktop OpenGL 3.2 unless told, gets none, and then draws on the processor
export GDK_GL="${GDK_GL:-gles}"
