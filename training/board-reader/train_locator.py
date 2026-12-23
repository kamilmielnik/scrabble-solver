"""Usage: python train_locator.py EPOCHS OUTPUT [START_WEIGHTS]. Needs data/train and data/val."""

import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

from generate import VIEW
from networks import *

D = "data/"
ep = int(sys.argv[1])
out = sys.argv[2]
dv = "cuda"
S = VIEW // 4


def load(n):
    return [
        torch.from_numpy(np.load(D + n + "/" + k + ".npy", mmap_mode="r" if k == "views" else None))
        for k in ("views", "quads", "dims")
    ]


V, Q, R = load("train")
K = int((R[:, 0] == 0).nonzero()[0]) if (R[:, 0] == 0).any() else len(R)
V, Q, R = V[:K], Q[:K], R[:K]
print("boards", K)
Vv, Qv, Rv = load("val")
N = len(V) * 2
m = Locator().to(dv).to(memory_format=torch.channels_last)
print(sum(p.numel() for p in m.parameters()), "params", flush=True)
if len(sys.argv) > 3:
    m.load_state_dict(torch.load(sys.argv[3]))
gy, gx = torch.meshgrid(torch.arange(S, device=dv) * 4 + 1.5, torch.arange(S, device=dv) * 4 + 1.5, indexing="ij")


def quad_h(q):  # unit square -> quad
    b = len(q)
    u = torch.tensor([[0.0, 0], [1, 0], [1, 1], [0, 1]], device=dv).double()
    A = torch.zeros(b, 8, 8, device=dv, dtype=torch.double)
    q = q.double()
    for i in range(4):
        A[:, 2 * i, 0] = u[i, 0]
        A[:, 2 * i, 1] = u[i, 1]
        A[:, 2 * i, 2] = 1
        A[:, 2 * i, 6:] = -q[:, i, :1] * u[i]
        A[:, 2 * i + 1, 3] = u[i, 0]
        A[:, 2 * i + 1, 4] = u[i, 1]
        A[:, 2 * i + 1, 5] = 1
        A[:, 2 * i + 1, 6:] = -q[:, i, 1:] * u[i]
    h = torch.linalg.solve(A, q.reshape(b, 8))
    return torch.cat([h, torch.ones(b, 1, device=dv).double()], 1).view(b, 3, 3)


def targets(q, r):
    hi = torch.linalg.inv(quad_h(q))
    p = torch.stack([gx, gy, torch.ones_like(gx)], -1).view(-1, 3).double()
    w = p @ hi.transpose(1, 2)
    uv = (w[..., :2] / w[..., 2:]).float().view(len(q), S, S, 2)
    mk = ((uv > 0) & (uv < 1)).all(-1) & (w[..., 2].view(len(q), S, S) > 0)
    u, v = uv[..., 0] * r[:, 1, None, None], uv[..., 1] * r[:, 0, None, None]
    hm = torch.exp(
        -((gx[None, None] - q[:, :, 0, None, None]) ** 2 + (gy[None, None] - q[:, :, 1, None, None]) ** 2) / (2 * 6**2)
    )
    a = 2 * np.pi
    return hm, mk.float(), torch.stack([(a * u).cos(), (a * u).sin(), (a * v).cos(), (a * v).sin()], 1)


def corners(o):
    b = len(o)
    h = o[:, :4].float().sigmoid()
    i = h.view(b, 4, -1).argmax(-1)
    cy, cx = i // S, i % S
    d = torch.arange(-2, 3, device=dv)
    yy = (cy[..., None, None] + d[:, None]).clamp(0, S - 1).expand(b, 4, 5, 5)
    xx = (cx[..., None, None] + d).clamp(0, S - 1).expand(b, 4, 5, 5)
    w = h[torch.arange(b, device=dv)[:, None, None, None], torch.arange(4, device=dv)[None, :, None, None], yy, xx] ** 2
    return (
        torch.stack([(w * xx).sum((-1, -2)) / w.sum((-1, -2)), (w * yy).sum((-1, -2)) / w.sum((-1, -2))], -1) * 4 + 1.5
    )


def loss(o, q, r):
    hm, mk, ph = targets(q, r)
    o = o.float()
    lh = (F.binary_cross_entropy_with_logits(o[:, :4], hm, reduction="none") * (1 + 40 * hm)).mean() * 4
    side = (mk.sum((1, 2)).clamp(1) / (r[:, 0] * r[:, 1])).sqrt()
    wt = mk * (side > 2.3).float()[:, None, None]
    lp = (((o[:, 5:] - ph) ** 2).sum(1) * wt).sum() / wt.sum().clamp(1)
    return lh, F.binary_cross_entropy_with_logits(o[:, 4], mk), lp


bs = 32
n = N // bs
o = torch.optim.AdamW(m.parameters(), 2e-3, weight_decay=0.01)
sch = torch.optim.lr_scheduler.OneCycleLR(o, 1.5e-3 if len(sys.argv) > 3 else 3e-3, ep * n, pct_start=0.1)
from concurrent.futures import ThreadPoolExecutor

ex = ThreadPoolExecutor(6)


def batch(j):
    j = np.sort(j)
    x = torch.from_numpy(np.stack([V[k // 2, k % 2].numpy() for k in j])).pin_memory()
    return x, Q[j // 2, j % 2].float(), R[j // 2].float()


t = time.time()
for e in range(ep):
    pm = np.random.permutation(N)[: n * bs].reshape(n, bs)
    T = torch.zeros(3, device=dv)
    q8 = []
    it = iter(pm)
    for _ in range(12):
        q8.append(ex.submit(batch, next(it)))
    for i in range(n):
        x, q, r = q8.pop(0).result()
        nx = next(it, None)
        if nx is not None:
            q8.append(ex.submit(batch, nx))
        x = x.to(dv, non_blocking=True).permute(0, 3, 1, 2).float() / 255 - 0.5
        b = len(x)
        q, r = q.to(dv), r.to(dv)
        x = (
            x * (1 + 0.4 * (torch.rand(b, 1, 1, 1, device=dv) - 0.5))
            + 0.3 * (torch.rand(b, 1, 1, 1, device=dv) - 0.5)
            + 0.1 * (torch.rand(b, 3, 1, 1, device=dv) - 0.5)
        )
        fl = torch.rand(b, device=dv) < 0.5  # mirror: cheap extra geometry
        x = torch.where(fl[:, None, None, None], x.flip(3), x)
        qf = q.clone()
        qf[..., 0] = VIEW - 1 - qf[..., 0]
        q = torch.where(fl[:, None, None], qf[:, [1, 0, 3, 2]], q)
        with torch.autocast("cuda", torch.bfloat16):
            y = m(x.to(memory_format=torch.channels_last))
        a, k, c = loss(y, q, r)
        o.zero_grad()
        (a + k + c).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(), 5)
        o.step()
        sch.step()
        T += torch.stack([a, k, c]).detach()
    m.eval()
    E = [[], []]
    PH = []
    with torch.no_grad():
        for v in (0, 1):
            for i in range(0, len(Vv), 50):
                y = m(Vv[i : i + 50, v].to(dv).permute(0, 3, 1, 2).float() / 255 - 0.5)
                q = Qv[i : i + 50, v].to(dv).float()
                r = Rv[i : i + 50].to(dv).float()
                side = (q[:, 0] - q[:, 2]).norm(dim=-1) / 1.414
                E[v].append((corners(y) - q).norm(dim=-1).amax(1) / (side / r.amax(1)))
                if v:
                    PH.append(loss(y, q, r)[2])
    m.train()
    s = " | ".join(
        f"max corner err (cells) med {torch.cat(z).median():.2f} p90 {torch.cat(z).quantile(0.9):.2f}" for z in E
    )
    print(f"ep {e} loss {(T / n).tolist()} {s} | phase {torch.stack(PH).mean():.3f} {time.time() - t:.0f}s", flush=True)
    torch.save(m.state_dict(), out)
