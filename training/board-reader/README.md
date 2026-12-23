# Board reader training

The app fills the board from an image with two small neural networks that run in the browser
(`packages/scrabble-solver/src/board-reader`). This directory holds everything that made them. It is not a part of any
published package, and nothing here runs in CI.

- **Locator** finds the corners of the board and the lines between its cells.
- **Cells** reads one cell at a time: empty, a blank, or one of 49 letters and digraphs. It also tells whether a letter
  is on a used blank, which games mark with no points, a `0`, or another color.

Both learned only from boards drawn by `generate.py`. Real photos are used only to check the result.

## Setup

1. Install dependencies, e.g. with [uv](https://docs.astral.sh/uv/): `uv sync`. Training needs a GPU.
2. Download fonts from [google/fonts](https://github.com/google/fonts) to `fonts/`. The networks were trained with
   the families below, from commit `ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`:

   ```shell
   git clone --filter=blob:none --no-checkout https://github.com/google/fonts fonts
   cd fonts
   git sparse-checkout set apache/robotoslab ufl/ubuntu ufl/ubuntusans $(printf 'ofl/%s ' alata alegreyasans archivo arsenal asap assistant b612 baloo2 barlow barlowsemicondensed belleza bitter cabin catamaran cinzel comfortaa cormorantgaramond cormorantsc crimsontext didactgothic dmsans dosis ebgaramond encodesans exo2 figtree firasans forum fredoka gelasio gothica1 heebo hind inter josefinsans jost kanit karla lato leaguespartan lexend librebaskerville lora manrope marcellus marcellussc mitr montserrat mulish notosans notoserif nunito nunitosans oldstandardtt opensans outfit overpass oxygen philosopher playfairdisplay plusjakartasans poppins prata prompt prozalibre ptsans publicsans questrial quicksand rajdhani raleway righteous rubik sarabun sharetech signika sora sourcesans3 spectral tenorsans titilliumweb trirong urbanist varelaround worksans)
   git checkout ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9
   ```

## Improving the networks

To teach the cells network something new (a tile design, a letter), change `generate.py` and continue from the current
weights:

```shell
export OMP_NUM_THREADS=1 # generate.py starts one process per CPU core
python generate.py data/val 600 778
python generate.py data/cells 8000 200 cells
python train_cells.py 8 cells.pt cells:800000 --start weights/cells.pt
python accuracy_per_language.py cells.pt
```

Then replace `weights/cells.pt`, run `python export.py`, which writes the models that the app downloads, and check them:

```shell
bun evaluate.ts
```

It reads the images in `images/` and its subdirectories, and compares them with your transcriptions (see the comment in `evaluate.ts`).

A new letter also needs a new class in `generate.py`, and training from scratch, without `--start`. After that, set
`boardImages` of the language in `packages/scrabble-solver/src/i18n/constants.ts`. A unit test fails if that flag does
not match the letters that the network knows.

## How the current weights were made

The first version, trained from scratch, saw few boards of games:

```shell
python generate.py data/val 600 777
python generate.py data/train 14000 1
python train_locator.py 6 weights/locator.pt

python generate.py data/cells 9000 5 cells
python generate.py data/cells2 9000 6 cells
python generate.py data/cells3 6000 7 cells
python train_cells.py 14 first.pt cells:900000
python train_cells.py 8 second.pt cells2:600000 cells:300000 --start first.pt
python train_cells.py 7 third.pt cells3:600000 cells2:300000 --start second.pt
python average.py weights/cells.pt first.pt:0.25 second.pt:0.35 third.pt:0.4
```

The second one continued from it, after `generate.py` learned to draw boards of games: tiles in many colors, used
blanks, bonuses that look like letters, zoomed boards, panels and racks:

```shell
python generate.py data/train 12000 101
python generate.py data/cells 8000 102 cells
python train_locator.py 6 locator1.pt weights/locator.pt
python train_cells.py 8 first.pt cells:800000 --start weights/cells.pt

python generate.py data/val 600 778
python generate.py data/train 12000 103
python generate.py data/cells 8000 104 cells
python generate.py data/cells2 8000 105 cells
python train_locator.py 9 weights/locator.pt locator1.pt
python train_cells.py 12 a.pt cells:800000 --start first.pt
python train_cells.py 8 b.pt train:800000 --start a.pt
python average.py ab.pt a.pt:0.5 b.pt:0.5
python train_cells.py 11 c.pt cells2:600000 cells:200000 --start ab.pt
python average.py weights/cells.pt a.pt:0.2 b.pt:0.3 c.pt:0.5
```

Running this again gives similar networks, not identical ones, because `generate.py` was improved between the data sets.
The data sets of the second version take 20 GB. Both networks do not fit in 8 GB of GPU memory at the same time.

## Other files

- `kernels.ts` holds the inner loops in AssemblyScript, compiled to WebAssembly SIMD:

  ```shell
  bunx --package assemblyscript@0.28.21 asc kernels.ts -O3 --noAssert --enable simd --runtime stub --initialMemory 1600 -o ../../packages/scrabble-solver/src/board-reader/models/kernels.wasm
  ```

- `render_fixture.py` renders `packages/scrabble-solver/src/test/board.jpg`, the image that the tests of the app
  read. `screenshot.png` next to it is a screenshot of the app with the same board.
