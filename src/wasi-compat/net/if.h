#pragma once
#define IFF_UP 1
#define IFF_LOOPBACK 8
#ifdef __cplusplus
extern "C"
#endif
unsigned if_nametoindex(const char*);
