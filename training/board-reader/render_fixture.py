"""Usage: python render_fixture.py [SEED]

Renders the image that the tests of the app read: a photo of a board with known words and two blanks. "_" is a blank.
"""

import sys

import cv2
import numpy as np

import generate

OUTPUT = generate.HERE + "/../../packages/scrabble-solver/src/test/board.jpg"
BOARD = """
...............
...............
....J..........
....U..........
....M...Z......
....P_OTO......
....E...D......
....R...I......
....S...A......
.....QUICK.....
.........E.....
......E_VY.....
...............
...............
...............
""".split()

seed = int(sys.argv[1]) if len(sys.argv) > 1 else 24
classes = {".": 0, "_": 1} | {letter: index for index, letter in enumerate(generate.CLASSES)}
labels = np.array([[classes[character] for character in row] for row in BOARD])
render = generate.render


def render_photo(r):
    """Draws random boards until one is a photo (not an app) of the right size."""
    while True:
        board = render(r)
        if board[2].shape == labels.shape and not board[4]:
            return board


generate.layout = lambda _r, rows, columns: labels if (rows, columns) == labels.shape else np.zeros((rows, columns), int)
generate.render = render_photo
image, _, _ = generate.scene(np.random.default_rng(seed))
scale = min(1, 900 / max(image.shape))
image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
cv2.imwrite(OUTPUT, image[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 85])
