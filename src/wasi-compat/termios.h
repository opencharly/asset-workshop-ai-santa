#pragma once
typedef unsigned tcflag_t;typedef unsigned char cc_t;
struct termios{tcflag_t c_iflag,c_oflag,c_cflag,c_lflag;cc_t c_cc[32];};
#define ICANON 2
#define ECHO 8
#define VMIN 6
#define VTIME 5
#define TCSANOW 0
#include <sys/ioctl.h>
struct winsize{unsigned short ws_row,ws_col,ws_xpixel,ws_ypixel;};
#ifndef TIOCGWINSZ
#define TIOCGWINSZ 0x5413
#endif
#ifdef __cplusplus
extern "C" {
#endif
int tcgetattr(int,struct termios*);int tcsetattr(int,int,const struct termios*);
#ifdef __cplusplus
}
#endif
