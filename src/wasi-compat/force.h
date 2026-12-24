#pragma once
#ifndef __ASSEMBLER__
#include <sys/socket.h>
#include <sys/types.h>
#include <unistd.h>
#ifdef __cplusplus
extern "C" {
#endif
#ifndef SO_ERROR
#define SO_ERROR 4
#endif
#define SO_RCVTIMEO 20
#define SO_SNDTIMEO 21
#ifndef SO_REUSEADDR
#define SO_REUSEADDR 2
#endif
#ifndef SO_REUSEPORT
#define SO_REUSEPORT 15
#endif
#ifndef MSG_NOSIGNAL
#define MSG_NOSIGNAL 0
#endif
int socket(int,int,int);int setsockopt(int,int,int,const void*,socklen_t);
int bind(int,const struct sockaddr*,socklen_t);int listen(int,int);int connect(int,const struct sockaddr*,socklen_t);
int getsockname(int,struct sockaddr*__restrict,socklen_t*__restrict);int getpeername(int,struct sockaddr*__restrict,socklen_t*__restrict);
#define PRIO_PROCESS 0
int setpriority(int,unsigned,int);
unsigned getuid(void);
int dup(int);
int socketpair(int,int,int,int[2]);int kill(pid_t,int);
#include <pthread.h>
#include <sched.h>
int sched_get_priority_min(int);int sched_get_priority_max(int);
int pthread_attr_getschedparam(const pthread_attr_t*__restrict,struct sched_param*__restrict);int pthread_attr_setschedparam(pthread_attr_t*__restrict,const struct sched_param*__restrict);
#ifdef __cplusplus
}
#endif
#endif
