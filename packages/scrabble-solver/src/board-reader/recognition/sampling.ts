import { type Homography, transform } from './homography';
import { type Pixels } from './types';

/** What the networks see outside of the image. They were trained with it. */
const OUTSIDE = 114;

/** Shrinking only starts to matter when more than one pixel of the image falls on a pixel of the sample. */
const MIN_SHRINKING = 1.3;

const MAX_SHRINKING = 8;

/** Red, green and blue of every pixel, without alpha. */
interface ShrunkImage {
  data: Float32Array;
  height: number;
  scaleX: number;
  scaleY: number;
  width: number;
}

/**
 * Shrinks the image by averaging pixels. Sampling a big image directly would skip most of its pixels.
 */
export function shrink(image: Pixels, shrinking: number): ShrunkImage {
  const scale = shrinking > MIN_SHRINKING ? 1 / Math.min(shrinking, MAX_SHRINKING) : 1;
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const columns = getShares(image.width, width);
  const rows = getShares(image.height, height);
  const narrow = new Float32Array(width * image.height * 3);
  const data = new Float32Array(width * height * 3);

  for (let y = 0; y < image.height; ++y) {
    for (const { share, source, target } of columns) {
      const from = (y * image.width + source) * 4;
      const to = (y * width + target) * 3;
      narrow[to] += share * image.data[from];
      narrow[to + 1] += share * image.data[from + 1];
      narrow[to + 2] += share * image.data[from + 2];
    }
  }

  for (const { share, source, target } of rows) {
    const from = source * width * 3;
    const to = target * width * 3;

    for (let index = 0; index < width * 3; ++index) {
      data[to + index] += share * narrow[from + index];
    }
  }

  return { data, height, scaleX: width / image.width, scaleY: height / image.height, width };
}

/**
 * Cuts a square out of the image, as the input of a network. `toImage` takes its pixels to the pixels of the image.
 */
export function sample(image: ShrunkImage, toImage: Homography, size: number): Float32Array {
  const area = size * size;
  const output = new Float32Array(3 * area);

  for (let index = 0; index < area; ++index) {
    const [imageX, imageY] = transform(toImage, index % size, Math.floor(index / size));
    const x = imageX * image.scaleX;
    const y = imageY * image.scaleY;
    const left = Math.floor(x);
    const top = Math.floor(y);
    const right = x - left;
    const bottom = y - top;

    for (let channel = 0; channel < 3; ++channel) {
      const value =
        (1 - right) * (1 - bottom) * readChannel(image, left, top, channel) +
        right * (1 - bottom) * readChannel(image, left + 1, top, channel) +
        (1 - right) * bottom * readChannel(image, left, top + 1, channel) +
        right * bottom * readChannel(image, left + 1, top + 1, channel);
      output[channel * area + index] = value / 255 - 0.5;
    }
  }

  return output;
}

function readChannel({ data, height, width }: ShrunkImage, x: number, y: number, channel: number): number {
  const isInside = x >= 0 && y >= 0 && x < width && y < height;
  return isInside ? data[(y * width + x) * 3 + channel] : OUTSIDE;
}

/** Lists what part of each target pixel comes from which source pixel, along one side of the image. */
function getShares(sourceSize: number, targetSize: number) {
  const step = sourceSize / targetSize;
  const shares: { share: number; source: number; target: number }[] = [];

  for (let target = 0; target < targetSize; ++target) {
    const start = target * step;
    const end = Math.min(sourceSize, start + step);

    for (let source = Math.floor(start); source < end; ++source) {
      const share = (Math.min(end, source + 1) - Math.max(start, source)) / step;
      shares.push({ share, source, target });
    }
  }

  return shares;
}
