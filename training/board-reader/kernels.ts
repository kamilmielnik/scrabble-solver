// SIMD convolution kernels. Tensors are planar f32; the caller zeroes the output.
export function finish(out: usize, bias: usize, channels: i32, area: i32, relu: i32): void {
  const zero = f32x4.splat(0);
  for (let o = 0; o < channels; ++o) {
    const b = load<f32>(bias + ((<usize>o) << 2)),
      vb = f32x4.splat(b);
    let p = out + ((<usize>o * area) << 2),
      i = 0;
    for (; i + 3 < area; i += 4, p += 16) {
      const v = f32x4.add(v128.load(p), vb);
      v128.store(p, relu ? f32x4.max(v, zero) : v);
    }
    for (; i < area; ++i, p += 4) {
      const v = load<f32>(p) + b;
      store<f32>(p, relu && v < 0 ? 0 : v);
    }
  }
}

export function pointwise(w: usize, x: usize, out: usize, ci: i32, co: i32, area: i32): void {
  const plane = (<usize>area) << 2;
  for (let o = 0; o < co; ++o) {
    const t = out + o * plane,
      row = w + ((<usize>o * ci) << 2);
    let i = 0;
    for (; i + 3 < ci; i += 4) {
      const q = row + ((<usize>i) << 2);
      const a = load<f32>(q),
        b = load<f32>(q, 4),
        c = load<f32>(q, 8),
        d = load<f32>(q, 12);
      const va = f32x4.splat(a),
        vb = f32x4.splat(b),
        vc = f32x4.splat(c),
        vd = f32x4.splat(d);
      let p0 = x + i * plane,
        p1 = p0 + plane,
        p2 = p1 + plane,
        p3 = p2 + plane,
        s = t,
        j = 0;
      for (; j + 3 < area; j += 4, p0 += 16, p1 += 16, p2 += 16, p3 += 16, s += 16) {
        v128.store(
          s,
          f32x4.add(
            v128.load(s),
            f32x4.add(
              f32x4.add(f32x4.mul(va, v128.load(p0)), f32x4.mul(vb, v128.load(p1))),
              f32x4.add(f32x4.mul(vc, v128.load(p2)), f32x4.mul(vd, v128.load(p3))),
            ),
          ),
        );
      }
      for (; j < area; ++j, p0 += 4, p1 += 4, p2 += 4, p3 += 4, s += 4)
        store<f32>(s, load<f32>(s) + a * load<f32>(p0) + b * load<f32>(p1) + c * load<f32>(p2) + d * load<f32>(p3));
    }
    for (; i < ci; ++i) {
      const a = load<f32>(row + ((<usize>i) << 2));
      let p = x + i * plane,
        s = t;
      for (let j = 0; j < area; ++j, p += 4, s += 4) store<f32>(s, load<f32>(s) + a * load<f32>(p));
    }
  }
}

/** Accumulates one kernel row of `k` taps: out[y][x] += sum(w[t] * in[y][x * stride + t * dilation]). */
function taps(w: usize, k: i32, x: usize, out: usize, n: i32, stride: i32, dilation: i32): void {
  for (let t = 0; t < k; ++t) {
    const a = load<f32>(w + ((<usize>t) << 2)),
      va = f32x4.splat(a);
    let p = x + ((<usize>(t * dilation)) << 2),
      s = out,
      j = 0;
    if (stride == 1) {
      for (; j + 3 < n; j += 4, p += 16, s += 16) v128.store(s, f32x4.add(v128.load(s), f32x4.mul(va, v128.load(p))));
      for (; j < n; ++j, p += 4, s += 4) store<f32>(s, load<f32>(s) + a * load<f32>(p));
    } else {
      for (; j + 3 < n; j += 4, p += 32, s += 16)
        v128.store(
          s,
          f32x4.add(v128.load(s), f32x4.mul(va, v128.shuffle<f32>(v128.load(p), v128.load(p, 16), 0, 2, 4, 6))),
        );
      for (; j < n; ++j, p += 8, s += 4) store<f32>(s, load<f32>(s) + a * load<f32>(p));
    }
  }
}

/** m: padded input side, n: output side. Stride is 1 or 2. */
export function spatial(
  w: usize,
  x: usize,
  out: usize,
  ci: i32,
  co: i32,
  k: i32,
  m: i32,
  n: i32,
  stride: i32,
  dilation: i32,
  depthwise: i32,
): void {
  const inputs = depthwise ? 1 : ci;
  for (let o = 0; o < co; ++o) {
    for (let i = 0; i < inputs; ++i) {
      const kernel = w + ((<usize>(o * inputs + i) * k * k) << 2),
        plane = x + ((<usize>(depthwise ? o : i) * m * m) << 2);
      for (let y = 0; y < n; ++y) {
        const target = out + ((<usize>(o * n + y) * n) << 2);
        for (let r = 0; r < k; ++r)
          taps(
            kernel + ((<usize>(r * k)) << 2),
            k,
            plane + ((<usize>(y * stride + r * dilation) * m) << 2),
            target,
            n,
            stride,
            dilation,
          );
      }
    }
  }
}
