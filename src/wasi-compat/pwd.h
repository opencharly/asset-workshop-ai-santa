#pragma once
struct passwd{char*pw_dir;char*pw_name;};
#ifdef __cplusplus
extern "C"
#endif
struct passwd*getpwuid(unsigned);
