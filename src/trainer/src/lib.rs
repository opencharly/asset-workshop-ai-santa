//! LoRA on the last feed-forward layer of Qwen3.5, trained with Burn.
//! The frozen network was run once by santa-llama; `work.bin` holds what
//! this layer sees (`x`) and what the last block put out (`h`), so
//!   logits = head * rms_norm(h + (x*A)*B)
//! is exact and only A and B need gradients.
use burn::{
    module::{Module, Param},
    optim::{AdamWConfig, GradientsParams},
    tensor::{activation::log_softmax, Device, Int, Tensor, TensorData},
};

pub struct Workshop { pub layer: u32, pub nin: usize, pub ne: usize, pub n: usize, pub nv: usize,
    norm: Vec<f32>, head: Vec<f32>, target: Vec<i32>, x: Vec<f32>, h: Vec<f32> }

impl Workshop {
    pub fn parse(b: &[u8]) -> Result<Self, String> {
        let u = |i: usize| b.get(i * 4..i * 4 + 4).map(|s| u32::from_le_bytes(s.try_into().unwrap())).ok_or("file too short");
        if u(0)? != 0x4654_4e53 { return Err("not a workshop file".into()); }
        let (layer, nin, ne, n, nv) = (u(1)?, u(2)? as usize, u(3)? as usize, u(4)? as usize, u(5)? as usize);
        if b.len() != 4 * (6 + ne + nv * ne + n + n * nin + n * ne) { return Err("workshop file has the wrong size".into()); }
        let mut p = 24;
        let mut f = |k: usize| { let v = b[p..p + 4 * k].chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect::<Vec<_>>(); p += 4 * k; v };
        let (norm, head) = (f(ne), f(nv * ne));
        let target = f(n).iter().map(|v| v.to_bits() as i32).collect();
        let (x, h) = (f(n * nin), f(n * ne));
        Ok(Self { layer, nin, ne, n, nv, norm, head, target, x, h })
    }
}

#[derive(Module, Debug)]
struct Lora { a: Param<Tensor<2>>, b: Param<Tensor<2>> }

struct Rng(u64);
impl Rng { fn next(&mut self) -> u64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; self.0 }
    fn unit(&mut self) -> f32 { (self.next() >> 40) as f32 / (1u64 << 24) as f32 } }

pub struct Config { pub steps: usize, pub batch: usize, pub rank: usize, pub lr: f64 }
impl Default for Config { fn default() -> Self { Self { steps: 150, batch: 256, rank: 16, lr: 3e-3 } } }

/// Trains on `d`, a device with autodiff, calling `log(step, loss, accuracy)` every ten steps; returns the adapter file.
pub async fn train(w: Workshop, c: Config, d: Device, mut log: impl FnMut(usize, f32, f32)) -> Vec<u8> {
    let t2 = |v: Vec<f32>, r: usize, k: usize| Tensor::<2>::from_data(TensorData::new(v, [r, k]), &d);
    // fold the norm's weight into the head: head*(norm*y) == (head*norm)*y
    let mut hw = w.head; for r in hw.chunks_exact_mut(w.ne) { for (v, n) in r.iter_mut().zip(&w.norm) { *v *= n; } }
    let head = t2(hw, w.nv, w.ne).transpose();
    let (x, h) = (t2(w.x, w.n, w.nin), t2(w.h, w.n, w.ne));
    let y = Tensor::<1, Int>::from_data(TensorData::new(w.target, [w.n]), &d);
    let mut rng = Rng(0x5a17a_c1a5);
    let s = (2.0 / w.nin as f32).sqrt();
    let a0 = (0..w.nin * c.rank).map(|_| (rng.unit() + rng.unit() + rng.unit() - 1.5) * s).collect();
    let mut m = Lora { a: Param::from_tensor(t2(a0, w.nin, c.rank)), b: Param::from_tensor(t2(vec![0.; c.rank * w.ne], c.rank, w.ne)) };
    let mut opt = AdamWConfig::new().with_weight_decay(0.01).init();
    let batch = c.batch.min(w.n);
    let mut order: Vec<i32> = (0..w.n as i32).collect();
    let mut at = w.n;
    for step in 0..=c.steps {
        if at + batch > w.n { for i in (1..w.n).rev() { order.swap(i, (rng.next() % (i as u64 + 1)) as usize); } at = 0; }
        let ix = Tensor::<1, Int>::from_data(TensorData::new(order[at..at + batch].to_vec(), [batch]), &d);
        at += batch;
        let o = h.clone().select(0, ix.clone()) + x.clone().select(0, ix.clone()).matmul(m.a.val()).matmul(m.b.val());
        let o = o.clone() / (o.powi_scalar(2).mean_dim(1) + 1e-6).sqrt();
        let lp = log_softmax(o.matmul(head.clone()), 1);
        let want = y.clone().select(0, ix).reshape([batch, 1]);
        let loss = lp.clone().gather(1, want.clone()).mean().neg();
        if step % 10 == 0 {
            let acc = lp.argmax(1).equal(want).int().sum();
            let l = loss.clone().into_data_async().await.unwrap().iter::<f32>().next().unwrap();
            let k = acc.into_data_async().await.unwrap().iter::<f32>().next().unwrap();
            log(step, l, k / batch as f32);
        }
        if step == c.steps { break; }
        let lr = c.lr * (1.0 - 0.9 * step as f64 / c.steps as f64);
        let g = GradientsParams::from_grads(loss.backward(), &m);
        m = opt.step(lr, m, g);
    }
    let mut out = Vec::new();
    for v in [0x4154_4e53u32, w.layer, w.nin as u32, w.ne as u32, c.rank as u32] { out.extend(v.to_le_bytes()); }
    for t in [m.a.val(), m.b.val()] { for v in t.into_data_async().await.unwrap().iter::<f32>() { out.extend(v.to_le_bytes()); } }
    out
}

pub fn progress(step: usize, steps: usize, loss: f32, acc: f32) -> String {
    let k = step * 24 / steps.max(1);
    format!("  🎄 [{}🛷{}] step {step:>3}/{steps}  loss {loss:.3}  words right {:.0}%", "=".repeat(k), "·".repeat(24 - k), acc * 100.0)
}

#[cfg(all(feature = "gpu", target_arch = "wasm32"))]
mod web {
    use super::*;
    use burn::tensor::Device;
    use wasm_bindgen::prelude::*;
    use std::cell::RefCell;
    thread_local!(static DEVICE: RefCell<Option<Device>> = const { RefCell::new(None) });
    /// Trains on the page's WebGPU device.
    #[wasm_bindgen]
    pub async fn train_webgpu(workshop: &[u8], steps: usize, log: js_sys::Function) -> Result<Vec<u8>, JsValue> {
        let w = Workshop::parse(workshop).map_err(|e| JsValue::from_str(&e))?;
        let known = DEVICE.with_borrow(Clone::clone);
        let d = match known { Some(d) => d, None => {
            let d = Device::wgpu_options().init_async().await.map_err(|e| JsValue::from_str(&e.to_string()))?;
            DEVICE.set(Some(d.clone())); d } };
        let c = Config { steps, ..Default::default() };
        Ok(train(w, c, d.autodiff(), |s, l, a| { let _ = log.call1(&JsValue::NULL, &progress(s, steps, l, a).into()); }).await)
    }
}
