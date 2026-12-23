/* eslint-disable max-lines, max-statements */

/** The exports of `kernels.wasm`. Its source is `training/board-reader/kernels.ts`. */
interface Kernels {
  finish: (output: number, biases: number, ...sizes: number[]) => void;
  memory: WebAssembly.Memory;
  pointwise: (weights: number, input: number, output: number, ...sizes: number[]) => void;
  spatial: (weights: number, input: number, output: number, ...sizes: number[]) => void;
}

/** A stack of square planes, one per channel, row by row. */
interface Tensor {
  channels: number;
  data: Float32Array;
  size: number;
}

interface Weights {
  biases: Float32Array;
  outputs: number;
  weights: Float32Array;
}

interface Convolution extends Weights {
  dilation: number;
  isDepthwise: boolean;
  kernelSize: number;
  relu: boolean;
  stride: number;
  type: 'conv';
}

interface Linear extends Weights {
  type: 'linear';
}

/** `save` puts the current tensor in a slot, for `add` and `cat` (concatenate) to use later. */
interface SlotOperation {
  slot: string;
  type: 'add' | 'cat' | 'save';
}

interface Upsampling {
  type: 'up';
}

type Operation = Convolution | Linear | SlotOperation | Upsampling;

interface WeightsJson {
  bias: number;
  count: number;
  out: number;
  scales: number;
  weights: number;
}

interface ConvolutionJson extends WeightsJson {
  /** Dilation */
  d: number;
  /** Number of groups that the channels are split into */
  g: number;
  /** Kernel size */
  k: number;
  relu: number;
  /** Stride */
  s: number;
  type: 'conv';
}

interface LinearJson extends WeightsJson {
  type: 'linear';
}

type OperationJson = ConvolutionJson | LinearJson | SlotOperation | Upsampling;

interface ModelJson {
  classes: string[] | null;
  ops: OperationJson[];
}

const FLOAT_SIZE = 4;
/** WebAssembly SIMD instructions work on 16 bytes at once. */
const ALIGNMENT = 16;
/** AssemblyScript keeps its own data at the beginning of the memory. */
const MEMORY_START = 1024;

/**
 * Hands out arrays in the memory that the WebAssembly kernels see, or regular ones without the kernels.
 * Weights stay there for good, the tensors of a run only until the next one.
 */
export class Memory {
  public readonly kernels?: Kernels;

  private position = MEMORY_START;

  private runStart = MEMORY_START;

  /**
   * Browsers without WebAssembly SIMD (Safari below 16.4) use the JavaScript kernels, which are 2-3 times slower.
   */
  public static async create(wasm: ArrayBuffer): Promise<Memory> {
    try {
      const { instance } = await WebAssembly.instantiate(wasm, { env: { abort: throwAborted } });
      return new Memory(instance.exports as unknown as Kernels);
    } catch {
      return new Memory();
    }
  }

  constructor(kernels?: Kernels) {
    this.kernels = kernels;
  }

  public allocate(length: number): Float32Array {
    if (!this.kernels) {
      return new Float32Array(length);
    }

    const array = new Float32Array(this.kernels.memory.buffer, this.position, length).fill(0);
    this.position += Math.ceil((length * FLOAT_SIZE) / ALIGNMENT) * ALIGNMENT;
    return array;
  }

  public keepAllocated(): void {
    this.runStart = this.position;
  }

  public startRun(): void {
    this.position = this.runStart;
  }
}

/**
 * Runs a small convolutional neural network. A model file is a header length (uint32), a JSON header with the operations
 * and their weights: one byte per weight, scaled per output. `training/board-reader/export.py` writes it.
 */
export class NeuralNetwork {
  /** What the outputs mean, for a network that classifies images. */
  public readonly classes: string[];

  private readonly memory: Memory;

  private readonly operations: Operation[];

  constructor(model: ArrayBuffer, memory: Memory) {
    const headerLength = new DataView(model).getUint32(0, true);
    const header = new TextDecoder().decode(new Uint8Array(model, FLOAT_SIZE, headerLength));
    const { classes, ops } = JSON.parse(header) as ModelJson;
    const weights = model.slice(FLOAT_SIZE + headerLength);

    this.classes = classes ?? [];
    this.memory = memory;
    this.operations = ops.map((operation) => readOperation(operation, weights, memory));
    memory.keepAllocated();
  }

  public run(input: Float32Array, channels: number, size: number): Float32Array {
    this.memory.startRun();
    const saved: Record<string, Tensor> = {};
    let tensor: Tensor = { channels, data: input, size };

    for (const operation of this.operations) {
      switch (operation.type) {
        case 'add':
          tensor = add(tensor, saved[operation.slot], this.memory);
          break;
        case 'cat':
          tensor = concatenate(tensor, saved[operation.slot], this.memory);
          break;
        case 'conv':
          tensor = convolve(operation, tensor, this.memory);
          break;
        case 'linear':
          tensor = connect(operation, tensor);
          break;
        case 'save':
          saved[operation.slot] = tensor;
          break;
        case 'up':
          tensor = upsample(tensor, this.memory);
          break;
        default:
          throw new Error('Unknown operation');
      }
    }

    return tensor.data.slice();
  }
}

function readOperation(json: OperationJson, buffer: ArrayBuffer, memory: Memory): Operation {
  if (json.type === 'conv') {
    return {
      ...readWeights(json, buffer, memory),
      dilation: json.d,
      isDepthwise: json.g > 1,
      kernelSize: json.k,
      relu: json.relu === 1,
      stride: json.s,
      type: 'conv',
    };
  }

  if (json.type === 'linear') {
    return { ...readWeights(json, buffer, memory), type: 'linear' };
  }

  return json;
}

function readWeights(json: WeightsJson, buffer: ArrayBuffer, memory: Memory): Weights {
  const quantized = new Int8Array(buffer, json.weights, json.count);
  const scales = new Float32Array(buffer, json.scales, json.out);
  const biases = memory.allocate(json.out);
  const weights = memory.allocate(json.count);
  const weightsPerOutput = json.count / json.out;

  biases.set(new Float32Array(buffer, json.bias, json.out));

  for (let index = 0; index < json.count; ++index) {
    weights[index] = quantized[index] * scales[Math.floor(index / weightsPerOutput)];
  }

  return { biases, outputs: json.out, weights };
}

function convolve(convolution: Convolution, input: Tensor, memory: Memory): Tensor {
  const { biases, dilation, isDepthwise, kernelSize, outputs, relu, stride, weights } = convolution;
  const { kernels } = memory;
  const padded = kernelSize === 1 ? input : pad(input, dilation * Math.floor(kernelSize / 2), memory);
  const size = Math.ceil(input.size / stride);
  const area = size * size;
  const data = memory.allocate(outputs * area);
  const output = { channels: outputs, data, size };

  if (kernels) {
    const addresses = [weights.byteOffset, padded.data.byteOffset, data.byteOffset] as const;

    if (kernelSize === 1) {
      kernels.pointwise(...addresses, input.channels, outputs, area);
    } else {
      const sizes = [input.channels, outputs, kernelSize, padded.size, size, stride, dilation, Number(isDepthwise)];
      kernels.spatial(...addresses, ...sizes);
    }

    kernels.finish(data.byteOffset, biases.byteOffset, outputs, area, Number(relu));
    return output;
  }

  if (kernelSize === 1) {
    mixChannels(convolution, input, output);
  } else {
    slideKernels(convolution, padded, output);
  }

  addBiases(convolution, output);
  return output;
}

/** Puts zeros around every plane, so that the kernel fits at the edges. */
function pad({ channels, data, size }: Tensor, padding: number, memory: Memory): Tensor {
  const paddedSize = size + 2 * padding;
  const padded = memory.allocate(channels * paddedSize * paddedSize);

  for (let channel = 0; channel < channels; ++channel) {
    for (let y = 0; y < size; ++y) {
      const start = (channel * size + y) * size;
      const target = (channel * paddedSize + y + padding) * paddedSize + padding;
      padded.set(data.subarray(start, start + size), target);
    }
  }

  return { channels, data: padded, size: paddedSize };
}

/** A 1x1 convolution without WebAssembly. Most of the work is here, and adding 4 channels at once is 2 times faster. */
function mixChannels({ outputs, weights }: Convolution, { channels, data }: Tensor, output: Tensor): void {
  const area = output.size * output.size;

  for (let outputChannel = 0; outputChannel < outputs; ++outputChannel) {
    const target = output.data.subarray(outputChannel * area, (outputChannel + 1) * area);
    const channelWeights = weights.subarray(outputChannel * channels, (outputChannel + 1) * channels);
    let channel = 0;

    for (; channel + 3 < channels; channel += 4) {
      const weight0 = channelWeights[channel];
      const weight1 = channelWeights[channel + 1];
      const weight2 = channelWeights[channel + 2];
      const weight3 = channelWeights[channel + 3];
      const start0 = channel * area;
      const start1 = start0 + area;
      const start2 = start1 + area;
      const start3 = start2 + area;

      for (let index = 0; index < area; ++index) {
        target[index] +=
          weight0 * data[start0 + index] +
          weight1 * data[start1 + index] +
          weight2 * data[start2 + index] +
          weight3 * data[start3 + index];
      }
    }

    for (; channel < channels; ++channel) {
      const weight = channelWeights[channel];
      const start = channel * area;

      for (let index = 0; index < area; ++index) {
        target[index] += weight * data[start + index];
      }
    }
  }
}

/**
 * Bigger convolutions without WebAssembly. The networks only have kernels of 3x3 and 5x5: writing out their rows makes
 * them 2 times faster than a loop.
 */
function slideKernels(convolution: Convolution, { channels, data, size }: Tensor, output: Tensor): void {
  const { dilation, isDepthwise, kernelSize, outputs, stride, weights } = convolution;
  const inputsPerOutput = isDepthwise ? 1 : channels;

  for (let kernelRow = 0; kernelRow < outputs * inputsPerOutput * kernelSize; ++kernelRow) {
    const kernel = Math.floor(kernelRow / kernelSize);
    const outputChannel = Math.floor(kernel / inputsPerOutput);
    const inputChannel = isDepthwise ? outputChannel : kernel % inputsPerOutput;
    const weight0 = weights[kernelRow * kernelSize];
    const weight1 = weights[kernelRow * kernelSize + 1];
    const weight2 = weights[kernelRow * kernelSize + 2];
    const weight3 = weights[kernelRow * kernelSize + 3];
    const weight4 = weights[kernelRow * kernelSize + 4];

    for (let y = 0; y < output.size; ++y) {
      const target = (outputChannel * output.size + y) * output.size;
      let source = (inputChannel * size + y * stride + (kernelRow % kernelSize) * dilation) * size;

      if (kernelSize === 3) {
        for (let x = 0; x < output.size; ++x, source += stride) {
          output.data[target + x] +=
            weight0 * data[source] + weight1 * data[source + dilation] + weight2 * data[source + 2 * dilation];
        }
      } else {
        for (let x = 0; x < output.size; ++x, source += stride) {
          output.data[target + x] +=
            weight0 * data[source] +
            weight1 * data[source + dilation] +
            weight2 * data[source + 2 * dilation] +
            weight3 * data[source + 3 * dilation] +
            weight4 * data[source + 4 * dilation];
        }
      }
    }
  }
}

function addBiases({ biases, relu }: Convolution, { data, size }: Tensor): void {
  const area = size * size;

  for (let index = 0; index < data.length; ++index) {
    const value = data[index] + biases[Math.floor(index / area)];
    data[index] = relu ? Math.max(0, value) : value;
  }
}

function add(first: Tensor, second: Tensor, memory: Memory): Tensor {
  const data = memory.allocate(first.data.length);

  for (let index = 0; index < data.length; ++index) {
    data[index] = first.data[index] + second.data[index];
  }

  return { ...first, data };
}

function concatenate(first: Tensor, second: Tensor, memory: Memory): Tensor {
  const data = memory.allocate(first.data.length + second.data.length);
  data.set(first.data);
  data.set(second.data, first.data.length);
  return { channels: first.channels + second.channels, data, size: first.size };
}

/** Doubles the size of every plane by repeating its values. */
function upsample({ channels, data, size }: Tensor, memory: Memory): Tensor {
  const newSize = 2 * size;
  const upsampled = memory.allocate(channels * newSize * newSize);
  let target = 0;

  for (let channel = 0; channel < channels; ++channel) {
    for (let y = 0; y < newSize; ++y) {
      const start = (channel * size + Math.floor(y / 2)) * size;

      for (let x = 0; x < newSize; ++x) {
        upsampled[target] = data[start + Math.floor(x / 2)];
        ++target;
      }
    }
  }

  return { channels, data: upsampled, size: newSize };
}

/** A layer where every output depends on every input. */
function connect({ biases, outputs, weights }: Linear, { data }: Tensor): Tensor {
  const output = Float32Array.from(biases);

  for (let index = 0; index < weights.length; ++index) {
    output[Math.floor(index / data.length)] += weights[index] * data[index % data.length];
  }

  return { channels: outputs, data: output, size: 1 };
}

function throwAborted(): never {
  throw new Error('The WebAssembly kernels aborted');
}
