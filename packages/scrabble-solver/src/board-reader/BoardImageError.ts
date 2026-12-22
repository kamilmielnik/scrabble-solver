import { type BoardImageErrorReason } from '@/types';

export class BoardImageError extends Error {
  public readonly reason: BoardImageErrorReason;

  constructor(reason: BoardImageErrorReason) {
    super(`Cannot read a board from the image: ${reason}`);
    this.name = 'BoardImageError';
    this.reason = reason;
  }
}
