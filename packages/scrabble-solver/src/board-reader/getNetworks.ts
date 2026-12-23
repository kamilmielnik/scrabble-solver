import { Memory, NeuralNetwork } from './recognition/NeuralNetwork';
import { type Networks } from './recognition/recognizeBoard';

interface Files {
  cells: ArrayBuffer;
  kernels: ArrayBuffer;
  locator: ArrayBuffer;
}

export async function getNetworks({ cells, kernels, locator }: Files): Promise<Networks> {
  const memory = await Memory.create(kernels);
  return { cells: new NeuralNetwork(cells, memory), locator: new NeuralNetwork(locator, memory) };
}
