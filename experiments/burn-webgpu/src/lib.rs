use burn::backend::{Autodiff,Wgpu,wgpu::{init_setup_async,graphics::WebGpu,WgpuDevice}};
use burn::module::Module;
use burn::nn::{Linear,LinearConfig};
use burn::optim::{AdamWConfig,GradientsParams,Optimizer};
use burn::tensor::{activation::relu,backend::Backend,Distribution,Tensor,Shape};
use wasm_bindgen::prelude::*;
#[derive(Module,Debug)] struct M<B:Backend>{a:Linear<B>,b:Linear<B>}
#[wasm_bindgen] pub async fn train(log:js_sys::Function){type B=Autodiff<Wgpu>;let d=WgpuDevice::default();
init_setup_async::<WebGpu>(&d,Default::default()).await;
let mut m:M<B>=M{a:LinearConfig::new(8,64).init(&d),b:LinearConfig::new(64,1).init(&d)};
let mut o=AdamWConfig::new().init();
let x=Tensor::<B,2>::random(Shape::new([256,8]),Distribution::Uniform(-1.,1.),&d);
let y=x.clone().powi_scalar(2).sum_dim(1);
let t=js_sys::Date::now();
for i in 0..201{let p=m.b.forward(relu(m.a.forward(x.clone())));let l=(p-y.clone()).powi_scalar(2).mean();
if i%50==0{let v=l.clone().into_scalar_async().await.unwrap();let s=format!("step {i} loss {v} t={}ms",js_sys::Date::now()-t);let _=log.call1(&JsValue::NULL,&s.into());}
let g=GradientsParams::from_grads(l.backward(),&m);m=o.step(1e-2,m,g);}}
