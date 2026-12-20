export interface DataSample {
  id: string;
  inputs: [number, number];
  label: 0 | 1;
  name?: string;
  mislabeled?: boolean;
}

export interface DatasetInfo {
  id: 'fruit' | 'weather' | 'zone' | 'coral';
  title: string;
  subtitle: string;
  description: string;
  inputLabels: [string, string];
  inputUnits: [string, string];
  classLabels: [string, string];
  classColors: [string, string];
  recommendedHidden: number;
  limitationNote: string;
  samples: DataSample[];
  testSamples: DataSample[];
}

export interface NetworkState {
  inputSize: number;
  hiddenSize: number;
  outputSize: number;
  // weightsIH[hiddenIdx][inputIdx]
  weightsIH: number[][];
  biasH: number[];
  // weightsHO[outputIdx][hiddenIdx]
  weightsHO: number[][];
  biasO: number[];
  epoch: number;
  learningRate: number;
}

export interface ForwardResult {
  inputs: number[];
  hiddenPre: number[];
  hidden: number[];
  outputPre: number[];
  outputs: number[];
}

export interface EvaluationMetrics {
  loss: number;
  accuracy: number;
  correct: number;
  total: number;
  predictions: {
    sample: DataSample;
    probability: number;
    predicted: 0 | 1;
    correct: boolean;
  }[];
}

export interface TrainingHistoryPoint {
  epoch: number;
  loss: number;
  accuracy: number;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sigmoid(x: number): number {
  const clamped = Math.max(-20, Math.min(20, x));
  return 1 / (1 + Math.exp(-clamped));
}

export function sigmoidDerivativeFromOutput(y: number): number {
  return y * (1 - y);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Simplified single-neuron forward calculation used in Level 2.
 */
export function computeSingleNeuron(
  inputs: number[],
  weights: number[],
  bias: number
): { weightedSum: number; activation: number } {
  let weightedSum = bias;
  for (let i = 0; i < inputs.length; i++) {
    weightedSum += inputs[i] * (weights[i] ?? 0);
  }
  return {
    weightedSum,
    activation: sigmoid(weightedSum),
  };
}

/**
 * Initializes a deterministic 2-layer MLP with Xavier-style scaling.
 */
export function createNetwork(
  inputSize: number,
  hiddenSize: number,
  outputSize: number,
  learningRate = 0.6,
  seed = 42
): NetworkState {
  const rand = mulberry32(seed);
  const scaleIH = Math.sqrt(2 / (inputSize + hiddenSize));
  const scaleHO = Math.sqrt(2 / (hiddenSize + outputSize));

  const weightsIH: number[][] = [];
  const biasH: number[] = [];
  for (let h = 0; h < hiddenSize; h++) {
    const row: number[] = [];
    for (let i = 0; i < inputSize; i++) {
      row.push(Number(((rand() * 2 - 1) * scaleIH * 1.4).toFixed(4)));
    }
    weightsIH.push(row);
    biasH.push(Number(((rand() * 2 - 1) * 0.35).toFixed(4)));
  }

  const weightsHO: number[][] = [];
  const biasO: number[] = [];
  for (let o = 0; o < outputSize; o++) {
    const row: number[] = [];
    for (let h = 0; h < hiddenSize; h++) {
      row.push(Number(((rand() * 2 - 1) * scaleHO * 1.4).toFixed(4)));
    }
    weightsHO.push(row);
    biasO.push(Number(((rand() * 2 - 1) * 0.35).toFixed(4)));
  }

  return {
    inputSize,
    hiddenSize,
    outputSize,
    weightsIH,
    biasH,
    weightsHO,
    biasO,
    epoch: 0,
    learningRate,
  };
}

export function cloneNetwork(net: NetworkState): NetworkState {
  return {
    ...net,
    weightsIH: net.weightsIH.map((row) => [...row]),
    biasH: [...net.biasH],
    weightsHO: net.weightsHO.map((row) => [...row]),
    biasO: [...net.biasO],
  };
}

export function forwardPass(net: NetworkState, inputs: number[]): ForwardResult {
  const hiddenPre: number[] = [];
  const hidden: number[] = [];

  for (let h = 0; h < net.hiddenSize; h++) {
    let sum = net.biasH[h];
    for (let i = 0; i < net.inputSize; i++) {
      sum += inputs[i] * net.weightsIH[h][i];
    }
    hiddenPre.push(sum);
    hidden.push(sigmoid(sum));
  }

  const outputPre: number[] = [];
  const outputs: number[] = [];
  for (let o = 0; o < net.outputSize; o++) {
    let sum = net.biasO[o];
    for (let h = 0; h < net.hiddenSize; h++) {
      sum += hidden[h] * net.weightsHO[o][h];
    }
    outputPre.push(sum);
    outputs.push(sigmoid(sum));
  }

  return { inputs: [...inputs], hiddenPre, hidden, outputPre, outputs };
}

/**
 * Performs one full training epoch over the provided samples using backpropagation
 * with binary cross-entropy gradient (clean, fast, stable for sigmoid output).
 */
export function trainOneEpoch(
  net: NetworkState,
  samples: DataSample[]
): { network: NetworkState; loss: number; accuracy: number } {
  if (samples.length === 0) {
    return { network: net, loss: 0, accuracy: 0 };
  }

  const next = cloneNetwork(net);
  const lr = next.learningRate;

  // Center inputs slightly around 0 internally so sigmoid trains rapidly
  const gradIH = next.weightsIH.map((row) => row.map(() => 0));
  const gradBH = next.biasH.map(() => 0);
  const gradHO = next.weightsHO.map((row) => row.map(() => 0));
  const gradBO = next.biasO.map(() => 0);

  let totalLoss = 0;
  let correct = 0;

  for (const sample of samples) {
    const x = [sample.inputs[0] * 2 - 1, sample.inputs[1] * 2 - 1];
    const target = sample.label;
    const fwd = forwardPass(next, x);
    const y = fwd.outputs[0];

    const eps = 1e-6;
    const ySafe = clamp(y, eps, 1 - eps);
    totalLoss += -(target * Math.log(ySafe) + (1 - target) * Math.log(1 - ySafe));
    if ((y >= 0.5 ? 1 : 0) === target) {
      correct++;
    }

    // For BCE + sigmoid, dL/dz_out = y - target
    const dOut = y - target;
    gradBO[0] += dOut;
    for (let h = 0; h < next.hiddenSize; h++) {
      gradHO[0][h] += dOut * fwd.hidden[h];
      const dHidden = dOut * next.weightsHO[0][h] * sigmoidDerivativeFromOutput(fwd.hidden[h]);
      gradBH[h] += dHidden;
      for (let i = 0; i < next.inputSize; i++) {
        gradIH[h][i] += dHidden * x[i];
      }
    }
  }

  const invN = 1 / samples.length;
  for (let h = 0; h < next.hiddenSize; h++) {
    next.biasH[h] -= lr * gradBH[h] * invN;
    for (let i = 0; i < next.inputSize; i++) {
      next.weightsIH[h][i] -= lr * gradIH[h][i] * invN;
    }
  }
  next.biasO[0] -= lr * gradBO[0] * invN;
  for (let h = 0; h < next.hiddenSize; h++) {
    next.weightsHO[0][h] -= lr * gradHO[0][h] * invN;
  }

  next.epoch += 1;
  return {
    network: next,
    loss: Number((totalLoss * invN).toFixed(4)),
    accuracy: Number((correct / samples.length).toFixed(4)),
  };
}

export function trainEpochs(
  net: NetworkState,
  samples: DataSample[],
  epochs: number
): { network: NetworkState; history: TrainingHistoryPoint[] } {
  let current = net;
  const history: TrainingHistoryPoint[] = [];
  for (let i = 0; i < epochs; i++) {
    const res = trainOneEpoch(current, samples);
    current = res.network;
    history.push({ epoch: current.epoch, loss: res.loss, accuracy: res.accuracy });
  }
  return { network: current, history };
}

export function predictNormalized(net: NetworkState, inputs01: [number, number]): ForwardResult {
  const centered = [inputs01[0] * 2 - 1, inputs01[1] * 2 - 1];
  return forwardPass(net, centered);
}

export function evaluateNetwork(net: NetworkState, samples: DataSample[]): EvaluationMetrics {
  if (samples.length === 0) {
    return { loss: 0, accuracy: 0, correct: 0, total: 0, predictions: [] };
  }

  let totalLoss = 0;
  let correct = 0;
  const predictions = samples.map((sample) => {
    const fwd = predictNormalized(net, sample.inputs);
    const probability = fwd.outputs[0];
    const eps = 1e-6;
    const pSafe = clamp(probability, eps, 1 - eps);
    totalLoss += -(sample.label * Math.log(pSafe) + (1 - sample.label) * Math.log(1 - pSafe));
    const predicted: 0 | 1 = probability >= 0.5 ? 1 : 0;
    const isCorrect = predicted === sample.label;
    if (isCorrect) correct++;
    return { sample, probability, predicted, correct: isCorrect };
  });

  return {
    loss: Number((totalLoss / samples.length).toFixed(4)),
    accuracy: Number((correct / samples.length).toFixed(4)),
    correct,
    total: samples.length,
    predictions,
  };
}

/**
 * Generates a resolution x resolution grid of output probabilities [0..1]
 * to render the live decision boundary heatmap.
 */
export function computeDecisionBoundary(net: NetworkState, resolution = 16): number[][] {
  const grid: number[][] = [];
  for (let r = 0; r < resolution; r++) {
    const row: number[] = [];
    // y goes from 1 (top) to 0 (bottom)
    const y = 1 - r / (resolution - 1);
    for (let c = 0; c < resolution; c++) {
      const x = c / (resolution - 1);
      const fwd = predictNormalized(net, [x, y]);
      row.push(fwd.outputs[0]);
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Curated Croatian educational datasets designed for ages 12–15.
 */
export const DATASETS: Record<DatasetInfo['id'], DatasetInfo> = {
  fruit: {
    id: 'fruit',
    title: 'Voće: Jabuka ili Kruška',
    subtitle: 'Jednostavna linearna klasifikacija',
    description:
      'Mreža uči razlikovati jabuku od kruške na temelju dva svojstva: koliko je plod izdužen i koliko je težak.',
    inputLabels: ['Izduženost ploda', 'Težina ploda'],
    inputUnits: ['%', 'g (norm.)'],
    classLabels: ['Jabuka', 'Kruška'],
    classColors: ['#f43f5e', '#10b981'],
    recommendedHidden: 3,
    limitationNote:
      'Kad su dvije skupine jasno odvojene, mreža brzo uči. Ali što ako dobije zelenu jabuku čudnog oblika kakvu nikad nije vidjela?',
    samples: [
      { id: 'f1', inputs: [0.18, 0.25], label: 0, name: 'Crvena jabuka' },
      { id: 'f2', inputs: [0.24, 0.36], label: 0, name: 'Okrugla jabuka' },
      { id: 'f3', inputs: [0.15, 0.45], label: 0, name: 'Zimska jabuka' },
      { id: 'f4', inputs: [0.32, 0.22], label: 0, name: 'Mala jabuka' },
      { id: 'f5', inputs: [0.28, 0.52], label: 0, name: 'Sočna jabuka' },
      { id: 'f6', inputs: [0.38, 0.35], label: 0, name: 'Zlatna jabuka' },
      { id: 'f7', inputs: [0.21, 0.19], label: 0, name: 'Slatka jabuka' },
      { id: 'f8', inputs: [0.42, 0.28], label: 0, name: 'Jabuka Gala' },
      { id: 'f9', inputs: [0.68, 0.72], label: 1, name: 'Viljamovka' },
      { id: 'f10', inputs: [0.76, 0.61], label: 1, name: 'Duga kruška' },
      { id: 'f11', inputs: [0.82, 0.78], label: 1, name: 'Zrela kruška' },
      { id: 'f12', inputs: [0.64, 0.85], label: 1, name: 'Velika kruška' },
      { id: 'f13', inputs: [0.72, 0.55], label: 1, name: 'Tanka kruška' },
      { id: 'f14', inputs: [0.88, 0.69], label: 1, name: 'Kruška Abate' },
      { id: 'f15', inputs: [0.59, 0.76], label: 1, name: 'Šira kruška' },
      { id: 'f16', inputs: [0.85, 0.88], label: 1, name: 'Kraljevska kruška' },
    ],
    testSamples: [
      { id: 'ft1', inputs: [0.26, 0.30], label: 0, name: 'Testna jabuka' },
      { id: 'ft2', inputs: [0.79, 0.74], label: 1, name: 'Testna kruška' },
      { id: 'ft3', inputs: [0.46, 0.44], label: 0, name: 'Granična jabuka' },
      { id: 'ft4', inputs: [0.61, 0.60], label: 1, name: 'Manja kruška' },
    ],
  },
  weather: {
    id: 'weather',
    title: 'Vrijeme: Sunce ili Kiša',
    subtitle: 'Stvarni podaci s malo preklapanja',
    description:
      'Mreža procjenjuje treba li ti kišobran na temelju vlažnosti zraka i naoblake. Neki dani su nepredvidivi!',
    inputLabels: ['Naoblaka', 'Vlažnost zraka'],
    inputUnits: ['%', '%'],
    classLabels: ['Bez kiše', 'Kiša'],
    classColors: ['#f59e0b', '#38bdf8'],
    recommendedHidden: 4,
    limitationNote:
      'Zbog prirodnih iznimaka nijedan jednostavan model nema uvijek 100% točnosti na novim vremenskim podacima.',
    samples: [
      { id: 'w1', inputs: [0.12, 0.22], label: 0, name: 'Vedro jutro' },
      { id: 'w2', inputs: [0.25, 0.30], label: 0, name: 'Sunčan dan' },
      { id: 'w3', inputs: [0.35, 0.18], label: 0, name: 'Bura i sunce' },
      { id: 'w4', inputs: [0.48, 0.28], label: 0, name: 'Blagi oblaci' },
      { id: 'w5', inputs: [0.20, 0.55], label: 0, name: 'Sparno bez kiše' },
      { id: 'w6', inputs: [0.45, 0.48], label: 0, name: 'Promjenjivo suho' },
      { id: 'w7', inputs: [0.58, 0.35], label: 0, name: 'Sivi ali suhi oblaci' },
      { id: 'w8', inputs: [0.30, 0.42], label: 0, name: 'Proljetno popodne' },
      { id: 'w9', inputs: [0.78, 0.80], label: 1, name: 'Pljusak' },
      { id: 'w10', inputs: [0.88, 0.72], label: 1, name: 'Oblačno s kišom' },
      { id: 'w11', inputs: [0.65, 0.85], label: 1, name: 'Gusta kiša' },
      { id: 'w12', inputs: [0.72, 0.65], label: 1, name: 'Rosulja' },
      { id: 'w13', inputs: [0.92, 0.90], label: 1, name: 'Oluja' },
      { id: 'w14', inputs: [0.55, 0.74], label: 1, name: 'Ljetni pljusak' },
      { id: 'w15', inputs: [0.82, 0.58], label: 1, name: 'Kišna fronta' },
      { id: 'w16', inputs: [0.62, 0.60], label: 1, name: 'Vlažni oblaci' },
    ],
    testSamples: [
      { id: 'wt1', inputs: [0.18, 0.32], label: 0, name: 'Vedro popodne' },
      { id: 'wt2', inputs: [0.84, 0.82], label: 1, name: 'Jaki pljusak' },
      { id: 'wt3', inputs: [0.52, 0.52], label: 1, name: 'Neizvjestan dan' },
      { id: 'wt4', inputs: [0.40, 0.62], label: 0, name: 'Vlažna večer' },
    ],
  },
  zone: {
    id: 'zone',
    title: 'Robotička arena (XOR uzorak)',
    subtitle: 'Zašto trebamo skriveni sloj?',
    description:
      'Dijagonalni kutovi arene su sigurni, a druga dva opasni. Jedna ravna crta ne može ih razdvojiti — potreban je skriveni sloj!',
    inputLabels: ['Pozicija X', 'Pozicija Y'],
    inputUnits: ['m', 'm'],
    classLabels: ['Opasno', 'Sigurno'],
    classColors: ['#f43f5e', '#22d3ee'],
    recommendedHidden: 4,
    limitationNote:
      'Ako mreža ima premalo skrivenih neurona ili premalo epoha, zapet će u ravnoj granici i neće savladati dijagonalni uzorak.',
    samples: [
      { id: 'z1', inputs: [0.15, 0.18], label: 0, name: 'Kut DL' },
      { id: 'z2', inputs: [0.24, 0.25], label: 0, name: 'Zona DL' },
      { id: 'z3', inputs: [0.18, 0.30], label: 0, name: 'Rub DL' },
      { id: 'z4', inputs: [0.82, 0.80], label: 0, name: 'Kut GD' },
      { id: 'z5', inputs: [0.76, 0.75], label: 0, name: 'Zona GD' },
      { id: 'z6', inputs: [0.86, 0.70], label: 0, name: 'Rub GD' },
      { id: 'z7', inputs: [0.16, 0.84], label: 1, name: 'Kut GL' },
      { id: 'z8', inputs: [0.26, 0.78], label: 1, name: 'Zona GL' },
      { id: 'z9', inputs: [0.20, 0.70], label: 1, name: 'Rub GL' },
      { id: 'z10', inputs: [0.84, 0.16], label: 1, name: 'Kut DD' },
      { id: 'z11', inputs: [0.74, 0.24], label: 1, name: 'Zona DD' },
      { id: 'z12', inputs: [0.82, 0.32], label: 1, name: 'Rub DD' },
    ],
    testSamples: [
      { id: 'zt1', inputs: [0.20, 0.20], label: 0, name: 'Test DL' },
      { id: 'zt2', inputs: [0.80, 0.82], label: 0, name: 'Test GD' },
      { id: 'zt3', inputs: [0.22, 0.80], label: 1, name: 'Test GL' },
      { id: 'zt4', inputs: [0.80, 0.20], label: 1, name: 'Test DD' },
    ],
  },
  coral: {
    id: 'coral',
    title: 'Misija: Zdravlje koraljnog grebena',
    subtitle: 'Završni izazov — otkrij pogrešne podatke!',
    description:
      'Morska biologinja treba AI za praćenje grebena pomoću temperature i kiselosti mora. Jedan primjer u bazi ima pogrešnu oznaku — pronađi ga!',
    inputLabels: ['Temperatura mora', 'Kiselost mora'],
    inputUnits: ['°C (norm.)', 'indeks'],
    classLabels: ['Zdrav greben', 'Ugrožen greben'],
    classColors: ['#10b981', '#f43f5e'],
    recommendedHidden: 4,
    limitationNote:
      'Pogrešno označeni podaci (šum u podacima) uče model krivim pravilima. Kvaliteta podataka jednako je važna kao i sama mreža!',
    samples: [
      { id: 'c1', inputs: [0.18, 0.20], label: 0, name: 'Hladna čista uvala' },
      { id: 'c2', inputs: [0.28, 0.26], label: 0, name: 'Sjeverni greben' },
      { id: 'c3', inputs: [0.22, 0.42], label: 0, name: 'Duboki kanal' },
      { id: 'c4', inputs: [0.36, 0.30], label: 0, name: 'Zaštićeni pojas' },
      { id: 'c5', inputs: [0.42, 0.22], label: 0, name: 'Morska struja' },
      { id: 'c6', inputs: [0.24, 0.14], label: 0, name: 'Laguna istok' },
      { id: 'c7', inputs: [0.32, 0.46], label: 0, name: 'Koraljni luk' },
      // Deliberate mislabeled outlier students can catch and fix!
      {
        id: 'c8',
        inputs: [0.20, 0.25],
        label: 1,
        name: 'Oznaka senzora #08 (Sumnjivo!)',
        mislabeled: true,
      },
      { id: 'c9', inputs: [0.76, 0.72], label: 1, name: 'Topla plićina' },
      { id: 'c10', inputs: [0.84, 0.80], label: 1, name: 'Zakiseljeni zaljev' },
      { id: 'c11', inputs: [0.68, 0.78], label: 1, name: 'Južni sprud' },
      { id: 'c12', inputs: [0.82, 0.62], label: 1, name: 'Prezagrijana laguna' },
      { id: 'c13', inputs: [0.64, 0.68], label: 1, name: 'Izbjeljena zona' },
      { id: 'c14', inputs: [0.90, 0.88], label: 1, name: 'Kritična točka' },
    ],
    testSamples: [
      { id: 'ct1', inputs: [0.25, 0.28], label: 0, name: 'Novi čisti sektor' },
      { id: 'ct2', inputs: [0.78, 0.76], label: 1, name: 'Pregrijani sektor' },
      { id: 'ct3', inputs: [0.48, 0.50], label: 1, name: 'Granična zona' },
      { id: 'ct4', inputs: [0.30, 0.34], label: 0, name: 'Mirna uvala' },
    ],
  },
};
