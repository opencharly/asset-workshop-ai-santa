// santa-llama: the llama.cpp half of the workshop.
//   read  MODEL teach.txt keep.txt OUT   run the frozen model once, save what the last layer sees
//   ask   MODEL QUESTION...             answer (greedy)
//   wrap  MODEL ADAPTER PERCENT          add that much of Burn's LoRA to blk.N.ffn_down in the GGUF file, in place
#include "llama.h"
#include "ggml.h"
#include "gguf.h"
#include "ggml-backend.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <map>
#include <set>
#include <string>
#include <vector>
using V=std::vector<float>;
static std::string N_IN,N_OUT; static V g_in,g_out;
static bool cb(ggml_tensor*t,bool ask,void*){
  bool a=N_IN==t->name,b=N_OUT==t->name; if(ask) return a||b; if(!a&&!b) return true;
  if(t->type!=GGML_TYPE_F32){fprintf(stderr,"unexpected type of %s\n",t->name);exit(1);}
  V&d=a?g_in:g_out; size_t n=ggml_nelements(t),o=d.size(); d.resize(o+n); ggml_backend_tensor_get(t,d.data()+o,0,n*4); return true;}
static void die(const std::string&s){fprintf(stderr,"santa-llama: %s\n",s.c_str());exit(1);}
static std::vector<std::string> lines(const char*p){std::ifstream f(p);if(!f)die(std::string("cannot open ")+p);std::vector<std::string>r;std::string s;while(std::getline(f,s))if(!s.empty())r.push_back(s);return r;}
// "\\n" is a line break; a lesson ending in ~ stops mid-answer
static std::string unesc(std::string s){if(!s.empty()&&s.back()=='~')s.pop_back();std::string r;for(size_t i=0;i<s.size();i++)if(s[i]=='\\'&&i+1<s.size()&&s[i+1]=='n'){r+='\n';i++;}else r+=s[i];return r;}
static std::string prompt(const std::string&q){return "<|im_start|>user\n"+q+"<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n";}
struct G{gguf_context*g;ggml_context*m;std::string path;
  G(const char*p):path(p){gguf_init_params ip{true,&m};g=gguf_init_from_file(p,ip);if(!g)die("not a GGUF");}
  size_t off(const char*n){int64_t i=gguf_find_tensor(g,n);if(i<0)die(std::string("no tensor ")+n);return gguf_get_data_offset(g)+gguf_get_tensor_offset(g,i);}
  ggml_tensor*t(const char*n){return ggml_get_tensor(m,n);}
  V rows(FILE*f,const char*n,int64_t r0,int64_t nr){auto*x=t(n);if(!x)die(n);size_t rs=ggml_row_size(x->type,x->ne[0]);std::vector<char>b(rs*nr);fseeko(f,off(n)+rs*r0,SEEK_SET);if(fread(b.data(),1,b.size(),f)!=b.size())die("short read");V o(x->ne[0]*nr);
    if(x->type==GGML_TYPE_F32)memcpy(o.data(),b.data(),b.size());else ggml_get_type_traits(x->type)->to_float(b.data(),o.data(),o.size());return o;}};
template<class T>static void w(FILE*f,const T*p,size_t n){if(fwrite(p,sizeof(T),n,f)!=n)die("write failed (disk full?)");}
int main(int c,char**v){
  const char*gl=getenv("NGL");const int ngl=gl?atoi(gl):0; // layers on the GPU (the arm64 build; the wasm one has no GPU)
  llama_log_set([](ggml_log_level l,const char*s,void*){if(l==GGML_LOG_LEVEL_ERROR)fputs(s,stderr);},nullptr);
  if(c==5&&!strcmp(v[1],"wrap")){const float part=atof(v[4])/100;
    G g(v[2]);FILE*a=fopen(v[3],"rb");if(!a)die("no adapter");uint32_t h[5];if(fread(h,4,5,a)!=5||h[0]!=0x41544e53)die("bad adapter");
    uint32_t il=h[1],ni=h[2],no=h[3],r=h[4];V A(ni*r),B(r*no);if(fread(A.data(),4,A.size(),a)!=A.size()||fread(B.data(),4,B.size(),a)!=B.size())die("short adapter");
    std::string n="blk."+std::to_string(il)+".ffn_down.weight";auto*t=g.t(n.c_str());if(!t||t->ne[0]!=ni||t->ne[1]!=no)die("adapter does not fit "+n);
    FILE*f=fopen(v[2],"r+b");if(!f)die("cannot write model");V W=g.rows(f,n.c_str(),0,no);double d2=0,w2=0;
    for(uint32_t o=0;o<no;o++)for(uint32_t i=0;i<ni;i++){float d=0;for(uint32_t k=0;k<r;k++)d+=A[i*r+k]*B[k*no+o];d*=part;w2+=W[o*ni+i]*W[o*ni+i];d2+=d*d;W[o*ni+i]+=d;}
    std::vector<char>q(ggml_nbytes(t));ggml_quantize_chunk(t->type,W.data(),q.data(),0,no,ni,nullptr);fseeko(f,g.off(n.c_str()),SEEK_SET);w(f,q.data(),q.size());fclose(f);
    printf("%s: %u x %u %s changed by %.1f%%\n",n.c_str(),no,ni,ggml_type_name(t->type),100*sqrt(d2/w2));return 0;}
  const bool ask=c>=4&&!strcmp(v[1],"ask");
  if(!ask&&(c!=6||strcmp(v[1],"read")))die("usage: read MODEL TEACH KEEP OUT | wrap MODEL ADAPTER PERCENT | ask MODEL QUESTION...");
  ggml_backend_load_all();
  if(ngl){bool g=false;for(size_t i=0;i<ggml_backend_dev_count();i++){auto*d=ggml_backend_dev_get(i);auto t=ggml_backend_dev_type(d);if(t==GGML_BACKEND_DEVICE_TYPE_GPU||t==GGML_BACKEND_DEVICE_TYPE_IGPU){g=true;fprintf(stderr,"  on %s\n",ggml_backend_dev_description(d));}}if(!g)die("no GPU");}
  const char*th=getenv("THREADS");int nt=th?atoi(th):2;
  auto mp=llama_model_default_params();mp.n_gpu_layers=ngl;mp.load_mode=LLAMA_LOAD_MODE_NONE;auto*m=llama_model_load_from_file(v[2],mp);if(!m)die("model does not load");
  auto*vo=llama_model_get_vocab(m);const int nv=llama_vocab_n_tokens(vo),ne=llama_model_n_embd(m);int il=llama_model_n_layer(m)-1;
  if(!ask)N_IN="ffn_swiglu-"+std::to_string(il);if(!ask)N_OUT="l_out-"+std::to_string(il);
  auto cp=llama_context_default_params();cp.n_ctx=cp.n_batch=cp.n_ubatch=512;cp.n_threads=cp.n_threads_batch=nt;cp.cb_eval=cb;auto*x=llama_init_from_model(m,cp);if(!x)die("no context");
  auto tok=[&](const std::string&s){std::vector<llama_token>t(s.size()+8);int n=llama_tokenize(vo,s.c_str(),s.size(),t.data(),t.size(),false,true);t.resize(n);return t;};
  auto*b=llama_batch_ext_init(x);
  auto dec=[&](const std::vector<llama_token>&t,int p0,int from){llama_batch_ext_clear(b);
    for(size_t i=0;i<t.size();i++){llama_pos p=p0+i;int k=llama_batch_ext_add_token(b,0,t[i]);if(k<0||!llama_batch_ext_set_pos(b,k,&p)||!llama_batch_ext_set_output_logits(b,k,(int)i>=from))die("batch refused");}
    if(llama_process(x,LLAMA_PROCESS_TYPE_DECODE,b))die("decode failed");};
  std::vector<int>tgt;V wt;std::set<int>voc;V In,Out;int nin=0;
  auto topk=[&](const float*l,int k){std::vector<int>id(nv);for(int i=0;i<nv;i++)id[i]=i;std::partial_sort(id.begin(),id.begin()+k,id.end(),[&](int a,int q){return l[a]>l[q];});id.resize(k);return id;};
  auto piece=[&](int t){char s[64];int n=llama_token_to_piece(vo,t,s,64,0,false);return std::string(s,std::max(n,0));};
  if(ask){for(int q=3;q<c;q++){if(c>4)printf("Q: %s\nA: ",v[q]);auto t=tok(prompt(v[q]));int p=0;llama_memory_clear(llama_get_memory(x),true);
    for(int i=0;i<(getenv("N")?atoi(getenv("N")):80);i++){dec(t,p,t.size()-1);p+=t.size();int k=topk(llama_get_logits_ith(x,-1),1)[0];if(llama_vocab_is_eog(vo,k))break;auto s=piece(k);fwrite(s.data(),1,s.size(),stdout);fflush(stdout);t={k};}
    puts("");}return 0;}
  auto teach=lines(v[3]),keep=lines(v[4]);size_t done=0,all=teach.size()+keep.size();
  auto bar=[&]{done++;fprintf(stderr,"\r  reading lesson %zu/%zu ",done,all);};
  for(auto*file:{&teach,&keep})for(auto&s:*file){const bool raw=!s.rfind("<|im_start|>",0);size_t p=raw?s.rfind('|'):s.find('|'); // raw: a whole conversation in Qwen's own format
    if(p==std::string::npos)die("no | in: "+s);
    auto a=tok(raw?unesc(s.substr(0,p)):prompt(s.substr(0,p))),r=tok(unesc(s.substr(p+1))+(s.back()=='~'?"":"<|im_end|>"));auto t=a;t.insert(t.end(),r.begin(),r.end()-1);if(t.size()>512)die("lesson too long");
    llama_memory_clear(llama_get_memory(x),true);g_in.clear();g_out.clear();dec(t,0,a.size()-1);nin=g_in.size()/r.size();
    if(g_in.empty()||g_out.size()!=r.size()*ne||g_in.size()%r.size())die("features have an unexpected shape");
    In.insert(In.end(),g_in.begin(),g_in.end());Out.insert(Out.end(),g_out.begin(),g_out.end());
    for(size_t i=0;i<r.size();i++){tgt.push_back(r[i]);wt.push_back(1);voc.insert(r[i]);for(int k:topk(llama_get_logits_ith(x,a.size()-1+i),10))voc.insert(k);}bar();}
  fprintf(stderr,"\n");
  std::vector<int>ids(voc.begin(),voc.end());std::map<int,int>ix;for(size_t i=0;i<ids.size();i++)ix[ids[i]]=i;
  G g(v[2]);FILE*mf=fopen(v[2],"rb");const char*head=g.t("output.weight")?"output.weight":"token_embd.weight";
  FILE*f=fopen(v[5],"wb");if(!f)die("cannot write OUT");uint32_t h[6]={0x46544e53,(uint32_t)il,(uint32_t)nin,(uint32_t)ne,(uint32_t)tgt.size(),(uint32_t)ids.size()};w(f,h,6);
  V nw=g.rows(mf,"output_norm.weight",0,1);w(f,nw.data(),ne);for(int i:ids){V r=g.rows(mf,head,i,1);w(f,r.data(),ne);}
  for(int t:tgt){int j=ix[t];w(f,&j,1);}w(f,In.data(),In.size());w(f,Out.data(),Out.size());fclose(f);
  printf("%zu lessons, %zu tokens to learn, %zu candidate words, layer %d\n",all,tgt.size(),ids.size(),il);
  llama_batch_ext_free(b);llama_free(x);llama_model_free(m);return 0;}
