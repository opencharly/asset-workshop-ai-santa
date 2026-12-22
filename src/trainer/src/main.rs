//! santa-train WORKSHOP ADAPTER: the CPU version (a WASI program in unkernel).
use burn::backend::{Autodiff, NdArray};
use santa_train::{progress, train, Config, Workshop};
use std::{future::Future, pin::pin, task::{Context, Poll, Waker}};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() != 3 { eprintln!("usage: santa-train WORKSHOP ADAPTER"); std::process::exit(2); }
    let e = |n: &str| std::env::var(n).ok().and_then(|v| v.parse::<f64>().ok());
    let mut c = Config::default();
    if let Some(v) = e("STEPS") { c.steps = v as usize } if let Some(v) = e("RANK") { c.rank = v as usize } if let Some(v) = e("LR") { c.lr = v }
    let w = Workshop::parse(&std::fs::read(&a[1]).expect("cannot read the workshop file")).unwrap_or_else(|e| { eprintln!("santa-train: {e}"); std::process::exit(1) });
    let steps = c.steps;
    // NdArray never waits, so one poll is enough
    let mut f = pin!(train::<Autodiff<NdArray>>(w, c, Default::default(), |s, l, k| println!("{}", progress(s, steps, l, k))));
    let out = match f.as_mut().poll(&mut Context::from_waker(Waker::noop())) { Poll::Ready(v) => v, Poll::Pending => unreachable!() };
    std::fs::write(&a[2], out).expect("cannot write the adapter");
}
