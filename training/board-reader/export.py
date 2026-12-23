"""Usage: python export.py [OUTPUT_DIRECTORY [WEIGHTS_DIRECTORY]]

Writes weights/*.pt as the int8 models that the app downloads. Batch normalization is folded into the convolutions.
File format: [uint32 header length][JSON header][int8 weights, float32 scales and biases].
"""

import json
import os
import struct
import sys

import numpy as np
import torch
from torch import nn

from generate import CLASSES
from networks import *

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE + "/../../packages/scrabble-solver/src/board-reader/models"
WEIGHTS = sys.argv[2] if len(sys.argv) > 2 else HERE + "/weights"


def export(net, seq, path, classes=None):
    ops, blob = [], bytearray()

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob)
        blob.extend(a.tobytes())
        return o

    def weights(op, w, b):
        w = w.detach().cpu().numpy()
        f = w.reshape(len(w), -1)
        s = np.maximum(np.abs(f).max(1), 1e-8) / 127
        op.update(
            count=int(w.size),
            out=len(w),
            weights=put(np.round(f / s[:, None]).astype(np.int8)),
            scales=put(s.astype(np.float32)),
            bias=put(b.detach().cpu().numpy().astype(np.float32)),
        )
        ops.append(op)

    def walk(m):
        if isinstance(m, str):
            t, s = m.split(":") if ":" in m else (m, None)
            ops.append({"type": t, **({"slot": s} if s else {})})
        elif isinstance(m, Res):
            walk("save:r")
            walk(m.a)
            walk(m.b)
            walk("add:r")
        elif isinstance(m, nn.Sequential) and isinstance(m[0], nn.Conv2d):
            c, n = m[0], m[1]
            g = n.weight / (n.running_var + n.eps).sqrt()
            weights(
                dict(type="conv", k=c.kernel_size[0], s=c.stride[0], g=c.groups, d=c.dilation[0], relu=1),
                c.weight * g[:, None, None, None],
                n.bias - n.running_mean * g,
            )
        elif isinstance(m, nn.Sequential):
            [walk(x) for x in m]
        elif isinstance(m, nn.Conv2d):
            weights(dict(type="conv", k=1, s=1, g=1, d=1, relu=0), m.weight, m.bias)
        elif isinstance(m, nn.Linear):
            weights(dict(type="linear"), m.weight, m.bias)

    [walk(m) for m in seq]
    h = json.dumps(dict(classes=classes, ops=ops), ensure_ascii=False).encode()
    h += b" " * (-len(h) % 4)
    open(path, "wb").write(struct.pack("<I", len(h)) + h + blob)
    print(path, len(h) + len(blob), "bytes")


c = Cell(len(CLASSES) + 1)
c.load_state_dict(torch.load(WEIGHTS + "/cells.pt", map_location="cpu"))
c.eval()
export(c, [c.f, c.l], OUT + "/cells.bin", CLASSES)
l = Locator()
l.load_state_dict(torch.load(WEIGHTS + "/locator.pt", map_location="cpu"))
l.eval()
export(
    l,
    [
        l.d1,
        l.d2,
        "save:a",
        l.d3,
        "save:b",
        l.d4,
        "save:c",
        l.d5,
        "up",
        "cat:c",
        l.u4,
        "up",
        "cat:b",
        l.u3,
        "up",
        "cat:a",
        l.u2,
        l.o,
    ],
    OUT + "/locator.bin",
)
