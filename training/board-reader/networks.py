"""The two networks: Locator finds the board and its grid, Cell reads one square.

Cell has one more output than there are classes: whether the letter is on a used blank, as games mark it.
"""

import torch
import torch.nn.functional as F
from torch import nn


def cbr(i, o, k=3, s=1, g=1, d=1):
    return nn.Sequential(nn.Conv2d(i, o, k, s, d * (k // 2), d, g, bias=False), nn.BatchNorm2d(o), nn.ReLU())


class Res(nn.Module):
    """Depthwise 5x5 + pointwise pair, residual."""

    def __init__(s, c, d=1):
        super().__init__()
        s.a = cbr(c, c, 5, g=c, d=d)
        s.b = cbr(c, c, 1)

    def forward(s, x):
        return x + s.b(s.a(x))


class Cell(nn.Module):
    def __init__(s, n):
        super().__init__()
        s.f = nn.Sequential(
            cbr(3, 24, 3, 2),
            cbr(24, 48),
            Res(48),
            cbr(48, 80, 3, 2),
            Res(80),
            Res(80),
            cbr(80, 112, 3, 2),
            Res(112),
            Res(112),
            cbr(112, 48, 1),
        )
        s.d = nn.Dropout(0.2)
        s.l = nn.Linear(48 * 25, n)

    def forward(s, x):
        return s.l(s.d(s.f(x).flatten(1)))


class Locator(nn.Module):
    """Stride-4 output: 4 corner heatmaps, mask, cos/sin of the cell phase along x and y."""

    def __init__(s):
        super().__init__()
        s.d1 = cbr(3, 16, 3, 2)
        s.d2 = nn.Sequential(cbr(16, 32, 3, 2), Res(32))
        s.d3 = nn.Sequential(cbr(32, 56, 3, 2), Res(56), Res(56))
        s.d4 = nn.Sequential(cbr(56, 88, 3, 2), Res(88), Res(88), Res(88, 2))
        s.d5 = nn.Sequential(cbr(88, 128, 3, 2), Res(128), Res(128, 2), Res(128), Res(128, 2))
        s.u4 = nn.Sequential(cbr(216, 88, 1), Res(88))
        s.u3 = nn.Sequential(cbr(144, 56, 1), Res(56))
        s.u2 = nn.Sequential(cbr(88, 40, 1), Res(40))
        s.o = nn.Conv2d(40, 9, 1)

    def forward(s, x):
        a = s.d2(s.d1(x))
        b = s.d3(a)
        c = s.d4(b)
        d = s.d5(c)
        U = lambda t: F.interpolate(t, scale_factor=2, mode="nearest")
        c = s.u4(torch.cat([U(d), c], 1))
        b = s.u3(torch.cat([U(c), b], 1))
        return s.o(s.u2(torch.cat([U(b), a], 1)))
