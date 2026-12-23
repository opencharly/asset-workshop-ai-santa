# Typing a name never installs anything: unkernel would fetch the Debian package of an unknown command, and
# its own stand-ins, in the last folder of PATH, download claude, bun, uv and others. Read by every shell,
# after unkernel's own kw-*.sh, and by plain sh too. "sudo apt install" is still there for whoever wants a program
export KW_AUTO_APT=0
PATH=${PATH%:/usr/lib/kw/bin}
