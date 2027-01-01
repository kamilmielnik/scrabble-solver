"""Usage: python accuracy_per_language.py WEIGHTS

Accuracy on the tiles of data/val, with only the letters of a language allowed, as in the app.
"""

import sys

import numpy as np
import torch

from generate import CLASSES
from networks import *

L = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
T = {
    "English": L,
    "Polish": (L - set("QVX")) | set("ĄĆĘŁŃÓŚŹŻ"),
    "German": L | set("ÄÖÜ"),
    "Norwegian": (L - set("QXZ")) | set("ÆØÅ"),
    "Turkish": (L - set("QWX")) | set("ÇĞİÖŞÜ"),
    "Spanish": (L - set("KW")) | {"Ñ", "CH", "LL", "RR"},
    "Catalan": (L - set("KQWY")) | {"Ç", "L·L", "NY", "QU"},
}
m = Cell(len(CLASSES) + 1)
m.load_state_dict(torch.load(sys.argv[1], map_location="cpu"))
m.eval().cuda()
X = torch.from_numpy(np.load("data/val/crops.npy"))
Y = torch.from_numpy(np.load("data/val/labels.npy")).long()
with torch.no_grad():
    O = torch.cat(
        [m(X[i : i + 2048].cuda().permute(0, 3, 1, 2).float() / 255 - 0.5).cpu() for i in range(0, len(X), 2048)]
    )[:, :-1]
for n, t in T.items():
    ok = torch.tensor([i < 2 or c in t for i, c in enumerate(CLASSES)])
    k = ok[Y] & (Y > 1)
    p = O.masked_fill(~ok, -99)[k]
    a = p.argmax(1) == Y[k]
    c = p.softmax(1).amax(1)
    print(f"{n}: letters {a.float().mean():.4f}, wrong and not flagged {((~a) & (c >= 0.85)).float().mean():.4f}")
