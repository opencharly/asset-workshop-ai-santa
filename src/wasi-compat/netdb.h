#pragma once
#include <sys/socket.h>
#ifdef __cplusplus
extern "C" {
#endif
struct addrinfo{int ai_flags,ai_family,ai_socktype,ai_protocol;socklen_t ai_addrlen;struct sockaddr*ai_addr;char*ai_canonname;struct addrinfo*ai_next;};
#define AI_PASSIVE 1
#define AI_NUMERICHOST 4
#define AI_NUMERICSERV 1024
#define AI_ADDRCONFIG 32
#define NI_MAXHOST 255
#define NI_MAXSERV 32
#define NI_NUMERICHOST 1
#define NI_NUMERICSERV 2
#define EAI_AGAIN -3
#define EAI_SYSTEM -11
#define EAI_NONAME -2
#define EAI_FAIL -4
int getaddrinfo(const char*,const char*,const struct addrinfo*,struct addrinfo**);
void freeaddrinfo(struct addrinfo*);
int getnameinfo(const struct sockaddr*,socklen_t,char*,socklen_t,char*,socklen_t,int);
const char*gai_strerror(int);
#ifdef __cplusplus
}
#endif
