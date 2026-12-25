#include "force.h"
#include <netdb.h>
#include <ifaddrs.h>
#include <termios.h>
#include <pwd.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>
#include <netinet/in.h>
void*dlopen(const char*a,int b){return 0;} void*dlsym(void*a,const char*b){return 0;} int dlclose(void*a){return 0;} char*dlerror(void){return "no dl on WASI";}
/* The one TCP socket is the listener kwwasi opened (KWWASI_TCPLISTEN): fd 4. */
static int used;
int socket(int d,int t,int p){if(d!=AF_INET||used||!getenv("KWWASI_TCPLISTEN")){errno=EAFNOSUPPORT;return -1;}used=1;return 4;}
int setsockopt(int f,int l,int o,const void*v,socklen_t n){return 0;}
int bind(int f,const struct sockaddr*a,socklen_t n){return 0;} int listen(int f,int n){return 0;}
int connect(int f,const struct sockaddr*a,socklen_t n){errno=ENOSYS;return -1;}
int socketpair(int d,int t,int p,int s[2]){errno=ENOSYS;return -1;} /* the server then keeps idle connections in its threads */
int kill(pid_t p,int s){errno=ENOSYS;return -1;} /* there are no other processes */
static int nm(struct sockaddr*a,socklen_t*n){struct sockaddr_in s;memset(&s,0,sizeof s);s.sin_family=AF_INET;s.sin_addr.s_addr=htonl(0x7f000001);
 char*e=getenv("KWWASI_TCPLISTEN");e=e?strrchr(e,':'):0;s.sin_port=htons(e?atoi(e+1):0);socklen_t m=*n<sizeof s?*n:sizeof s;memcpy(a,&s,m);*n=sizeof s;return 0;}
int getsockname(int f,struct sockaddr*__restrict a,socklen_t*__restrict n){return nm(a,n);} int getpeername(int f,struct sockaddr*__restrict a,socklen_t*__restrict n){return nm(a,n);}
int setpriority(int a,unsigned b,int c){return 0;} unsigned getuid(void){return 1000;}
struct passwd*getpwuid(unsigned u){return 0;}
int tcgetattr(int f,struct termios*t){errno=ENOTTY;return -1;} int tcsetattr(int f,int a,const struct termios*t){return -1;}
int getifaddrs(struct ifaddrs**p){*p=0;return -1;} void freeifaddrs(struct ifaddrs*p){} unsigned if_nametoindex(const char*n){return 0;}
struct ai{struct addrinfo i;struct sockaddr_in s;};
int getaddrinfo(const char*h,const char*s,const struct addrinfo*q,struct addrinfo**r){struct ai*a=calloc(1,sizeof*a);a->s.sin_family=AF_INET;a->s.sin_addr.s_addr=htonl(0x7f000001);a->s.sin_port=htons(s?atoi(s):0);
 a->i.ai_family=AF_INET;a->i.ai_socktype=SOCK_STREAM;a->i.ai_addrlen=sizeof a->s;a->i.ai_addr=(struct sockaddr*)&a->s;*r=&a->i;return 0;}
void freeaddrinfo(struct addrinfo*a){free(a);}
int getnameinfo(const struct sockaddr*a,socklen_t n,char*h,socklen_t hn,char*s,socklen_t sn,int f){if(h&&hn>9)strcpy(h,"127.0.0.1");if(s&&sn)*s=0;return 0;}
const char*gai_strerror(int e){return "resolver not available";}
int sched_get_priority_min(int p){return 0;} int sched_get_priority_max(int p){return 0;}
int pthread_attr_getschedparam(const pthread_attr_t*__restrict a,struct sched_param*__restrict p){return 0;} int pthread_attr_setschedparam(pthread_attr_t*__restrict a,const struct sched_param*__restrict p){return 0;}
int flock(int f,int o){return 0;}
