"""Example: python train_cells.py 8 tuned.pt cells2:600000 cells:300000 --start base.pt"""

import argparse
import time

import numpy as np
import torch
import torch.nn.functional as F

from generate import CLASSES, IGNORED
from networks import *

p = argparse.ArgumentParser()
p.add_argument("epochs", type=int)
p.add_argument("output")
p.add_argument("data", nargs="+", metavar="DIRECTORY:CROPS")
p.add_argument("--start", help="weights to continue from, with a lower learning rate")
A = p.parse_args()
D = "data/"
ep = A.epochs
out = A.output
dv = "cuda"


def fetch(p, k):
    y, u = np.load(D + p + "/labels.npy"), np.load(D + p + "/played.npy")
    return np.load(D + p + "/crops.npy", mmap_mode="r")[:k], y[:k], u[:k]


parts = [fetch(d, int(k)) for d, k in (z.split(":") for z in A.data)]
X = torch.cat([torch.from_numpy(p[0].copy()) for p in parts]).to(dv)
Y = torch.cat([torch.from_numpy(p[1].copy()) for p in parts]).long().to(dv)
U = torch.cat([torch.from_numpy(p[2].copy()) for p in parts]).float().to(dv)
Xv = torch.from_numpy(np.load(D + "val/crops.npy"))
Yv = torch.from_numpy(np.load(D + "val/labels.npy")).long()
Uv = torch.from_numpy(np.load(D + "val/played.npy"))
K = len(CLASSES)
m = Cell(K + 1).to(dv).to(memory_format=torch.channels_last)
print(sum(p.numel() for p in m.parameters()), "params", flush=True)
if A.start:
    w = torch.load(A.start)
    if len(w["l.bias"]) == K:  # weights from before the network knew used blanks
        w["l.weight"] = torch.cat([w["l.weight"], w["l.weight"].new_zeros(1, w["l.weight"].shape[1])])
        w["l.bias"] = torch.cat([w["l.bias"], w["l.bias"].new_full((1,), -3)])
    m.load_state_dict(w)
bs = 1024
n = len(X) // bs
o = torch.optim.AdamW(m.parameters(), 1e-3 if A.start else 3e-3, weight_decay=0.02)
sch = torch.optim.lr_scheduler.OneCycleLR(o, 1.5e-3 if A.start else 4e-3, ep * n, pct_start=0.15)


def aug(x):
    b = len(x)
    x = (
        x * (1 + 0.3 * (torch.rand(b, 1, 1, 1, device=dv) - 0.5))
        + 0.3 * (torch.rand(b, 1, 1, 1, device=dv) - 0.5)
        + 0.12 * (torch.rand(b, 3, 1, 1, device=dv) - 0.5)
    )
    g = x.mean(1, keepdim=True)
    k = (torch.rand(b, 1, 1, 1, device=dv) < 0.15).float()
    return x * (1 - k) + g * k


def ev():
    m.eval()
    P = []
    with torch.no_grad(), torch.autocast("cuda", torch.bfloat16):
        for i in range(0, len(Xv), 4096):
            P.append(m(Xv[i : i + 4096].to(dv).permute(0, 3, 1, 2).float() / 255 - 0.5).float().cpu())
    m.train()
    P = torch.cat(P)
    return P[:, :K].argmax(1), P[:, K] > 0


t = time.time()
for e in range(ep):
    pm = torch.randperm(len(X), device=dv)
    L = 0
    for i in range(n):
        j = pm[i * bs : (i + 1) * bs]
        x = aug(X[j].permute(0, 3, 1, 2).float() / 255 - 0.5)
        y = Y[j]
        with torch.autocast("cuda", torch.bfloat16):
            z = m(x).float()
            l = F.cross_entropy(z[:, :K], y, label_smoothing=0.03)
            b = F.binary_cross_entropy_with_logits(z[:, K], (U[j] == 1).float(), reduction="none")
            k = (y > 1) & (U[j] != IGNORED)
            l = l + 0.5 * (b * k).sum() / k.sum().clamp(1)
        o.zero_grad()
        l.backward()
        o.step()
        sch.step()
        L += l.detach()
    P, B = ev()
    tl = Yv > 0
    a, b, c = (B & (Uv == 1)).sum(), (B & (Yv > 1) & (Uv != IGNORED)).sum(), (Uv == 1).sum()
    print(
        f"ep {e} loss {L / n:.3f} val {(P == Yv).float().mean():.4f} tiles {(P == Yv)[tl].float().mean():.4f} "
        f"used blanks found {a / c:.3f} right {a / b.clamp(1):.3f} {time.time() - t:.0f}s",
        flush=True,
    )
    torch.save(m.state_dict(), out)
c = {}
for a, b in zip(Yv.tolist(), P.tolist()):
    if a != b:
        c[CLASSES[a] + ">" + CLASSES[b]] = c.get(CLASSES[a] + ">" + CLASSES[b], 0) + 1
print(sorted(c.items(), key=lambda z: -z[1])[:25])
