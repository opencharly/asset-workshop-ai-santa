use burn::backend::{Autodiff,Wgpu};
use burn::module::Module;
use burn::nn::{Linear,LinearConfig};
use burn::optim::{AdamWConfig,GradientsParams,Optimizer};
use burn::tensor::{activation::relu,backend::Backend,Distribution,Tensor,Shape};
#[derive(Module,Debug)] struct M<B:Backend>{a:Linear<B>,b:Linear<B>}
fn main(){type B=Autodiff<Wgpu>;let d=Default::default();
let mut m:M<B>=M{a:LinearConfig::new(8,64).init(&d),b:LinearConfig::new(64,1).init(&d)};
let mut o=AdamWConfig::new().init();
let x=Tensor::<B,2>::random(Shape::new([256,8]),Distribution::Uniform(-1.,1.),&d);
let y=x.clone().powi_scalar(2).sum_dim(1);
let t=std::time::Instant::now();
for i in 0..201{let p=m.b.forward(relu(m.a.forward(x.clone())));let l=(p-y.clone()).powi_scalar(2).mean();
if i%50==0{println!("step {i} loss {} t={:?}",l.clone().into_scalar(),t.elapsed());}
let g=GradientsParams::from_grads(l.backward(),&m);m=o.step(1e-2,m,g);}}
