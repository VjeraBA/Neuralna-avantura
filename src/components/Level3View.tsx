import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { LEVEL_QUIZZES } from '../engine/gameData';
import {
  computeDecisionBoundary,
  createNetwork,
  DATASETS,
  evaluateNetwork,
  predictNormalized,
  trainEpochs,
  type DatasetInfo,
  type NetworkState,
  type TrainingHistoryPoint,
} from '../engine/neuralNetwork';
import { labSound } from '../engine/sound';
import type { Lab3DNetworkSnapshot } from '../three/NeuralLabScene';
import { NeuralDiagramSvg } from './NeuralDiagramSvg';
import { QuizEngine } from './QuizEngine';

interface Level3ViewProps {
  reducedMotion: boolean;
  onNetworkSync: (snap: Lab3DNetworkSnapshot) => void;
  onUpdateContext: (ctx: string) => void;
  onComplete: (res: {
    activityScore: number;
    bonusScore: number;
    quizScore: number;
    quizCorrect: number;
  }) => void;
  onBackToHub: () => void;
}

const DATASET_LIST: DatasetInfo['id'][] = ['fruit', 'weather', 'zone'];

export function Level3View({
  reducedMotion,
  onNetworkSync,
  onUpdateContext,
  onComplete,
  onBackToHub,
}: Level3ViewProps) {
  const [stage, setStage] = useState<'train' | 'quiz'>('train');
  const [datasetId, setDatasetId] = useState<DatasetInfo['id']>('fruit');
  const [hiddenCount, setHiddenCount] = useState<number>(3);
  const [learningRate, setLearningRate] = useState<number>(0.8);
  const [network, setNetwork] = useState<NetworkState>(() => createNetwork(2, 3, 1, 0.8, 42));
  const [history, setHistory] = useState<TrainingHistoryPoint[]>([]);
  const [isTraining, setIsTraining] = useState(false);
  const [testInput, setTestInput] = useState<[number, number]>([0.72, 0.68]);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [bestAccuracyAchieved, setBestAccuracyAchieved] = useState(0);

  const timerRef = useRef<number | null>(null);
  const dataset = DATASETS[datasetId];

  const resetModel = (nextDatasetId = datasetId, nextHidden = hiddenCount, nextLr = learningRate) => {
    setIsTraining(false);
    const seed = nextDatasetId === 'zone' ? 99 : nextDatasetId === 'weather' ? 21 : 42;
    const net = createNetwork(2, nextHidden, 1, nextLr, seed);
    setNetwork(net);
    setHistory([]);
    setAiNote(null);
  };

  // Real training loop inside browser
  useEffect(() => {
    if (!isTraining) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setNetwork((prev) => {
        const res = trainEpochs({ ...prev, learningRate }, dataset.samples, 6);
        const latest = res.history[res.history.length - 1];
        if (latest) {
          setHistory((h) => [...h, ...res.history].slice(-240));
          setBestAccuracyAchieved((b) => Math.max(b, latest.accuracy));
          if (res.network.epoch >= 360) {
            setIsTraining(false);
          }
        }
        return res.network;
      });
    }, 110);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTraining, dataset.samples, learningRate]);

  const trainEval = useMemo(() => evaluateNetwork(network, dataset.samples), [network, dataset.samples]);
  const testEval = useMemo(() => evaluateNetwork(network, dataset.testSamples), [network, dataset.testSamples]);
  const boundary = useMemo(() => computeDecisionBoundary(network, 14), [network]);
  const customPred = useMemo(() => predictNormalized(network, testInput), [network, testInput]);

  useEffect(() => {
    onNetworkSync({
      inputActivations: testInput,
      hiddenActivations: customPred.hidden,
      outputActivations: customPred.outputs,
      weightsIH: network.weightsIH,
      weightsHO: network.weightsHO,
      isTraining,
    });
    onUpdateContext(
      `Razina 3 (Treniraj svoju AI): skup podataka=${dataset.title}, skrivenih neurona=${hiddenCount}, epoha=${network.epoch}, točnost učenja=${(trainEval.accuracy * 100).toFixed(0)}%, točnost testa=${(testEval.accuracy * 100).toFixed(0)}%, gubitak=${trainEval.loss.toFixed(3)}.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network, testInput, isTraining, dataset.title, hiddenCount, trainEval.accuracy, trainEval.loss, testEval.accuracy]);

  const stepTrain = () => {
    labSound.playEpochTick(trainEval.accuracy);
    const res = trainEpochs({ ...network, learningRate }, dataset.samples, 15);
    setNetwork(res.network);
    setHistory((h) => [...h, ...res.history].slice(-240));
    const latest = res.history[res.history.length - 1];
    if (latest) setBestAccuracyAchieved((b) => Math.max(b, latest.accuracy));
  };

  const askAiExplain = async () => {
    setAiLoading(true);
    setAiNote(null);
    try {
      const resp = await fetch('/api/ai/explain-experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: `Skup podataka: ${dataset.title}. Arhitektura: 2 ulazna, ${hiddenCount} skrivena, 1 izlazni neuron. Stopa učenja: ${learningRate.toFixed(2)}. Epoha: ${network.epoch}. Točnost na učenju: ${(trainEval.accuracy * 100).toFixed(0)}%, pogreška (loss): ${trainEval.loss.toFixed(3)}. Točnost na novim testnim podacima: ${(testEval.accuracy * 100).toFixed(0)}% (${testEval.correct}/${testEval.total}).`,
        }),
      });
      const data = await resp.json();
      setAiNote(resp.ok ? data.explanation : data.error || 'Nije moguće dobiti AI objašnjenje.');
    } catch {
      setAiNote('Veza s AI savjetnikom trenutno nije dostupna.');
    } finally {
      setAiLoading(false);
    }
  };

  if (stage === 'quiz') {
    const bonus = bestAccuracyAchieved >= 0.85 ? 70 : bestAccuracyAchieved >= 0.7 ? 35 : 0;
    return (
      <QuizEngine
        title="Razina 3: Treniraj svoju AI"
        questions={LEVEL_QUIZZES[3]}
        onCancel={() => setStage('train')}
        onComplete={(correct, _total, quizScore) => {
          onComplete({
            activityScore: network.epoch >= 30 ? 220 : 160,
            bonusScore: bonus,
            quizScore,
            quizCorrect: correct,
          });
        }}
      />
    );
  }

  // Build SVG loss curve path
  const lossPoints = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * 260;
      const y = 76 - Math.min(1, pt.loss / 1.1) * 68;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const accPoints = history
    .map((pt, i) => {
      const x = (i / Math.max(1, history.length - 1)) * 260;
      const y = 76 - pt.accuracy * 68;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 animate-pop-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/70 bg-[#091124] px-5 py-4">
        <div>
          <p className="text-xs font-medium text-sky-300">
            Razina 3 · AI majstor · Prava neuronska mreža u pregledniku
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-bold text-white">Treniraj svoju AI</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-900/90 p-1 border border-slate-700/70">
            {DATASET_LIST.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setDatasetId(id);
                  const rec = DATASETS[id].recommendedHidden;
                  setHiddenCount(rec);
                  resetModel(id, rec, id === 'zone' ? 1.2 : 0.8);
                  setLearningRate(id === 'zone' ? 1.2 : 0.8);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  datasetId === id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {id === 'fruit' ? 'Voće' : id === 'weather' ? 'Vrijeme' : 'XOR arena'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onBackToHub}
            className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            Laboratorij
          </button>
        </div>
      </div>

      {/* Main split dashboard */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Controls + Decision boundary */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">{dataset.title}</h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">{dataset.description}</p>
            </div>

            {/* Decision boundary heatmap SVG */}
            <div className="rounded-xl border border-slate-800 bg-[#060c1d] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                <span>Granica odluke modela</span>
                <span>
                  <span className="inline-block h-2.5 w-2.5 rounded-sm mr-1" style={{ backgroundColor: dataset.classColors[0] }} />
                  {dataset.classLabels[0]}
                  <span className="inline-block h-2.5 w-2.5 rounded-sm ml-3 mr-1" style={{ backgroundColor: dataset.classColors[1] }} />
                  {dataset.classLabels[1]}
                </span>
              </div>
              <svg viewBox="0 0 280 280" className="w-full h-auto rounded-lg overflow-hidden" role="img" aria-label="Mapa granice odluke neuronske mreže">
                {boundary.map((row, r) =>
                  row.map((prob, c) => {
                    const size = 280 / boundary.length;
                    const color = prob >= 0.5 ? dataset.classColors[1] : dataset.classColors[0];
                    const opacity = 0.14 + Math.abs(prob - 0.5) * 0.85;
                    return (
                      <rect
                        key={`${r}-${c}`}
                        x={c * size}
                        y={r * size}
                        width={size + 0.5}
                        height={size + 0.5}
                        fill={color}
                        fillOpacity={opacity}
                      />
                    );
                  })
                )}
                {/* Training samples */}
                {dataset.samples.map((s) => (
                  <circle
                    key={s.id}
                    cx={s.inputs[0] * 280}
                    cy={(1 - s.inputs[1]) * 280}
                    r="6"
                    fill={dataset.classColors[s.label]}
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                ))}
                {/* Custom test marker */}
                <g transform={`translate(${testInput[0] * 280}, ${(1 - testInput[1]) * 280})`}>
                  <circle r="9" fill="none" stroke="#fde047" strokeWidth="2.5" />
                  <circle r="3.5" fill="#fde047" />
                </g>
              </svg>
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                <span>X: {dataset.inputLabels[0]} →</span>
                <span>↑ Y: {dataset.inputLabels[1]}</span>
              </div>
            </div>

            {/* Model hyperparameters */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="l3-hidden" className="flex justify-between text-xs text-slate-200 mb-1">
                  <span>Skriveni neuroni</span>
                  <span className="font-mono text-violet-300">{hiddenCount}</span>
                </label>
                <input
                  id="l3-hidden"
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={hiddenCount}
                  onChange={(e) => {
                    const nextH = parseInt(e.target.value, 10);
                    setHiddenCount(nextH);
                    resetModel(datasetId, nextH, learningRate);
                  }}
                  className="lab-slider w-full"
                />
              </div>
              <div>
                <label htmlFor="l3-lr" className="flex justify-between text-xs text-slate-200 mb-1">
                  <span>Stopa učenja</span>
                  <span className="font-mono text-cyan-300">{learningRate.toFixed(1)}</span>
                </label>
                <input
                  id="l3-lr"
                  type="range"
                  min={0.1}
                  max={1.8}
                  step={0.1}
                  value={learningRate}
                  onChange={(e) => setLearningRate(parseFloat(e.target.value))}
                  className="lab-slider w-full"
                />
              </div>
            </div>

            {/* Training controls */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  labSound.playClick();
                  setIsTraining((t) => !t);
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isTraining
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                {isTraining ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {isTraining ? 'Zaustavi' : 'Pokreni treniranje'}
              </button>
              <button
                type="button"
                disabled={isTraining}
                onClick={stepTrain}
                className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:border-cyan-400 disabled:opacity-45"
              >
                <StepForward className="h-4 w-4" aria-hidden="true" />
                +15 epoha
              </button>
              <button
                type="button"
                onClick={() => resetModel()}
                aria-label="Resetiraj treniranje"
                className="rounded-xl border border-slate-700 px-3 py-2.5 text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Metrics + live network + tester + charts */}
        <div className="lg:col-span-7 space-y-4">
          {/* KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="text-[11px] text-slate-400">Epoha</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">{network.epoch}</div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="text-[11px] text-slate-400">Točnost (učenje)</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
                {(trainEval.accuracy * 100).toFixed(0)}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="text-[11px] text-slate-400">Pogreška (Loss)</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-300">
                {trainEval.loss.toFixed(3)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="text-[11px] text-slate-400">Novi testni primjeri</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-300">
                {testEval.correct}/{testEval.total}
              </div>
            </div>
          </div>

          {/* Live neural network diagram */}
          <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-4">
            <div className="flex items-center justify-between mb-1">
              <h4 className="font-display text-sm font-bold text-white">Arhitektura mreže (2 – {hiddenCount} – 1)</h4>
              <span className="text-xs text-slate-400">Live težine i aktivacije</span>
            </div>
            <NeuralDiagramSvg
              inputActivations={testInput}
              hiddenActivations={customPred.hidden}
              outputActivations={customPred.outputs}
              inputLabels={dataset.inputLabels}
              outputLabels={[dataset.classLabels[1]]}
              weightsIH={network.weightsIH}
              weightsHO={network.weightsHO}
              showWeights={hiddenCount <= 4}
              isAnimating={isTraining || true}
              reducedMotion={reducedMotion}
              height={215}
            />
          </div>

          {/* Loss & Accuracy charts */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-amber-300">Smanjivanje pogreške (Loss)</span>
                <span className="font-mono text-slate-400">{trainEval.loss.toFixed(2)}</span>
              </div>
              <svg viewBox="0 0 260 82" className="w-full h-auto bg-slate-950/60 rounded-lg">
                <line x1="0" y1="76" x2="260" y2="76" stroke="rgba(148,163,184,0.2)" />
                {lossPoints ? (
                  <polyline fill="none" stroke="#f59e0b" strokeWidth="2.4" points={lossPoints} />
                ) : (
                  <text x="130" y="45" textAnchor="middle" fill="#64748b" fontSize="11">Pokreni treniranje za graf</text>
                )}
              </svg>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#091124] p-3.5">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-emerald-300">Točnost kroz epohe</span>
                <span className="font-mono text-slate-400">{(trainEval.accuracy * 100).toFixed(0)}%</span>
              </div>
              <svg viewBox="0 0 260 82" className="w-full h-auto bg-slate-950/60 rounded-lg">
                <line x1="0" y1="76" x2="260" y2="76" stroke="rgba(148,163,184,0.2)" />
                {accPoints ? (
                  <polyline fill="none" stroke="#10b981" strokeWidth="2.4" points={accPoints} />
                ) : (
                  <text x="130" y="45" textAnchor="middle" fill="#64748b" fontSize="11">Pokreni treniranje za graf</text>
                )}
              </svg>
            </div>
          </div>

          {/* Custom example tester + limitation + AI explain */}
          <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-white">Testiraj novi primjer (žuta točka na mapi)</h4>
              <span className="font-mono text-xs font-bold text-yellow-300">
                Odluka: {customPred.outputs[0] >= 0.5 ? dataset.classLabels[1] : dataset.classLabels[0]} ({(customPred.outputs[0] * 100).toFixed(0)}%)
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="l3-x" className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{dataset.inputLabels[0]}</span>
                  <span className="font-mono">{(testInput[0] * 100).toFixed(0)}%</span>
                </label>
                <input
                  id="l3-x"
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.02}
                  value={testInput[0]}
                  onChange={(e) => setTestInput([parseFloat(e.target.value), testInput[1]])}
                  className="lab-slider w-full"
                />
              </div>
              <div>
                <label htmlFor="l3-y" className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{dataset.inputLabels[1]}</span>
                  <span className="font-mono">{(testInput[1] * 100).toFixed(0)}%</span>
                </label>
                <input
                  id="l3-y"
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.02}
                  value={testInput[1]}
                  onChange={(e) => setTestInput([testInput[0], parseFloat(e.target.value)])}
                  className="lab-slider w-full"
                />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-100">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Ograničenje AI modela:</strong> {dataset.limitationNote}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={askAiExplain}
                disabled={aiLoading}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                {aiLoading ? 'Analiziram…' : 'Objasni rezultat (AI)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTraining(false);
                  setStage('quiz');
                }}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <span>Na provjeru znanja (5 pitanja)</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {aiNote && (
              <p className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3 text-xs leading-relaxed text-slate-200">
                {aiNote}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
