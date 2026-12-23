import { BoardImageError } from './BoardImageError';
import { type Pixels } from './recognition/types';

/** Bigger images are not more readable, but take longer. */
const MAX_SIZE = 2000;

/**
 * Uses a canvas of the page, because Safari below 16.4 has none in web workers.
 */
export async function readImage(image: Blob): Promise<Pixels> {
  try {
    const bitmap = await createImageBitmap(image);
    const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
      throw new Error('Canvas is not available');
    }

    // Transparent pixels would become black
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const { data, height, width } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { data, height, width };
  } catch {
    throw new BoardImageError('unreadable');
  }
}
