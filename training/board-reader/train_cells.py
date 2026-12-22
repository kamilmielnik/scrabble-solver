"""Example: python train_cells.py 8 tuned.pt cells2:600000 cells:300000 --start base.pt"""

import argparse
import time

import numpy as np
import torch
import torch.nn.functional as F

from generate import CLASSES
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
    y = np.load(D + p + "/labels.npy")
    return np.load(D + p + "/crops.npy", mmap_mode="r")[:k], y[:k]


parts = [fetch(d, int(k)) for d, k in (z.split(":") for z in A.data)]
X = torch.cat([torch.from_numpy(p[0].copy()) for p in parts]).to(dv)
Y = torch.cat([torch.from_numpy(p[1].copy()) for p in parts]).long().to(dv)
Xv = torch.from_numpy(np.load(D + "val/crops.npy"))
Yv = torch.from_numpy(np.load(D + "val/labels.npy")).long()
m = Cell(len(CLASSES)).to(dv).to(memory_format=torch.channels_last)
print(sum(p.numel() for p in m.parameters()), "params", flush=True)
if A.start:
    m.load_state_dict(torch.load(A.start))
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
            P.append(m(Xv[i : i + 4096].to(dv).permute(0, 3, 1, 2).float() / 255 - 0.5).argmax(1).cpu())
    m.train()
    P = torch.cat(P)
    return P


t = time.time()
for e in range(ep):
    pm = torch.randperm(len(X), device=dv)
    L = 0
    for i in range(n):
        j = pm[i * bs : (i + 1) * bs]
        x = aug(X[j].permute(0, 3, 1, 2).float() / 255 - 0.5)
        y = Y[j]
        with torch.autocast("cuda", torch.bfloat16):
            l = F.cross_entropy(m(x), y, label_smoothing=0.03)
        o.zero_grad()
        l.backward()
        o.step()
        sch.step()
        L += l.detach()
    P = ev()
    tl = Yv > 0
    print(
        f"ep {e} loss {L / n:.3f} val {(P == Yv).float().mean():.4f} tiles {(P == Yv)[tl].float().mean():.4f} {time.time() - t:.0f}s",
        flush=True,
    )
    torch.save(m.state_dict(), out)
c = {}
for a, b in zip(Yv.tolist(), P.tolist()):
    if a != b:
        c[CLASSES[a] + ">" + CLASSES[b]] = c.get(CLASSES[a] + ">" + CLASSES[b], 0) + 1
print(sorted(c.items(), key=lambda z: -z[1])[:25])
