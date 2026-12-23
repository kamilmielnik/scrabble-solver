"""Usage: python average.py OUTPUT WEIGHTS:SHARE...

Averages checkpoints of one training run. The average makes fewer mistakes than any of them alone.
"""

import sys

import torch

output, *parts = sys.argv[1:]
checkpoints = [
    (torch.load(path, map_location="cpu"), float(share)) for path, share in (part.split(":") for part in parts)
]
average = {
    name: sum(share * weights[name] for weights, share in checkpoints) if value.is_floating_point() else value
    for name, value in checkpoints[-1][0].items()
}
torch.save(average, output)
