import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Save,
  TrendingDown,
} from 'lucide-react';
import { LEVEL2_SCENARIOS, LEVEL_QUIZZES } from '../engine/gameData';
import { computeSingleNeuron } from '../engine/neuralNetwork';
import { labSound } from '../engine/sound';
import type { Lab3DNetworkSnapshot } from '../three/NeuralLabScene';
import { NeuralDiagramSvg } from './NeuralDiagramSvg';
import { QuizEngine } from './QuizEngine';

interface Level2ViewProps {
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

export function Level2View({
  reducedMotion,
  onNetworkSync,
  onUpdateContext,
  onComplete,
  onBackToHub,
}: Level2ViewProps) {
  const [stage, setStage] = useState<'lab' | 'quiz'>('lab');
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const scenario = LEVEL2_SCENARIOS[scenarioIdx];

  const [w1, setW1] = useState(scenario.initialWeights[0]);
  const [w2, setW2] = useState(scenario.initialWeights[1]);
  const [bias, setBias] = useState(scenario.initialBias);
  const [activeExampleIdx, setActiveExampleIdx] = useState(0);
  const [isAnimating, setIsAnimating] = useState(true);
  const [beforeSnapshot, setBeforeSnapshot] = useState<{ loss: number; w1: number; w2: number; bias: number } | null>(null);
  const [solvedScenarios, setSolvedScenarios] = useState<string[]>([]);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadScenario = (idx: number) => {
    const sc = LEVEL2_SCENARIOS[idx];
    setScenarioIdx(idx);
    setW1(sc.initialWeights[0]);
    setW2(sc.initialWeights[1]);
    setBias(sc.initialBias);
    setActiveExampleIdx(0);
    setBeforeSnapshot(null);
    setAiNote(null);
  };

  const results = useMemo(() => {
    let totalSqErr = 0;
    let correct = 0;
    const rows = scenario.examples.map((ex) => {
      const { weightedSum, activation } = computeSingleNeuron(ex.inputs, [w1, w2], bias);
      const err = ex.target - activation;
      totalSqErr += err * err;
      const predicted = activation >= 0.5 ? 1 : 0;
      const ok = predicted === ex.target;
      if (ok) correct++;
      return { ex, weightedSum, activation, err: Math.abs(err), ok };
    });
    const avgLoss = totalSqErr / scenario.examples.length;
    const activeRow = rows[activeExampleIdx] ?? rows[0];
    return { rows, avgLoss, correct, activeRow };
  }, [scenario, w1, w2, bias, activeExampleIdx]);

  useEffect(() => {
    const activeRow = results.activeRow;
    onNetworkSync({
      inputActivations: [activeRow.ex.inputs[0], activeRow.ex.inputs[1]],
      hiddenActivations: [
        Math.max(0.08, Math.min(0.95, 0.5 + (activeRow.ex.inputs[0] * w1) / 8)),
        Math.max(0.08, Math.min(0.95, 0.5 + (activeRow.ex.inputs[1] * w2) / 8)),
      ],
      outputActivations: [activeRow.activation],
      weightsIH: [
        [w1, 0.1],
        [0.1, w2],
      ],
      weightsHO: [[2.2, 2.2]],
    });
    onUpdateContext(
      `Razina 2 (${scenario.title}): težina w1=${w1.toFixed(2)}, w2=${w2.toFixed(2)}, bias=${bias.toFixed(2)}, prosječna pogreška=${results.avgLoss.toFixed(3)}, točnost=${results.correct}/${scenario.examples.length}.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, w1, w2, bias, results]);

  const isScenarioSolved = results.avgLoss < 0.15 && results.correct === scenario.examples.length;

  const markIfSolved = () => {
    if (isScenarioSolved && !solvedScenarios.includes(scenario.id)) {
      labSound.playCorrect();
      setSolvedScenarios((prev) => [...prev, scenario.id]);
    }
  };

  // Real gradient descent step on the simplified single neuron!
  const performLearningStep = (steps = 1) => {
    if (!beforeSnapshot) {
      setBeforeSnapshot({ loss: results.avgLoss, w1, w2, bias });
    }
    let nextW1 = w1;
    let nextW2 = w2;
    let nextB = bias;
    const lr = 0.75;
    for (let s = 0; s < steps; s++) {
      let g1 = 0;
      let g2 = 0;
      let gb = 0;
      for (const ex of scenario.examples) {
        const { activation } = computeSingleNeuron(ex.inputs, [nextW1, nextW2], nextB);
        const d = (activation - ex.target) * activation * (1 - activation);
        g1 += d * ex.inputs[0];
        g2 += d * ex.inputs[1];
        gb += d;
      }
      const n = scenario.examples.length;
      nextW1 = Math.max(-5, Math.min(5, nextW1 - (lr * g1) / n * 4));
      nextW2 = Math.max(-5, Math.min(5, nextW2 - (lr * g2) / n * 4));
      nextB = Math.max(-4, Math.min(4, nextB - (lr * gb) / n * 4));
    }
    setW1(Number(nextW1.toFixed(2)));
    setW2(Number(nextW2.toFixed(2)));
    setBias(Number(nextB.toFixed(2)));
    labSound.playEpochTick(1 - results.avgLoss);
  };

  const askAiExplain = async () => {
    setAiLoading(true);
    setAiNote(null);
    try {
      const resp = await fetch('/api/ai/explain-experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: `Scenarij: ${scenario.title}. Težine: w1 (${scenario.inputLabels[0]})=${w1.toFixed(2)}, w2 (${scenario.inputLabels[1]})=${w2.toFixed(2)}, bias=${bias.toFixed(2)}. Prosječna pogreška (MSE): ${results.avgLoss.toFixed(3)}. Točni primjeri: ${results.correct}/${scenario.examples.length}. Primjer na kojem gledamo: ${results.activeRow.ex.label} -> predviđanje ${(results.activeRow.activation * 100).toFixed(0)}%, točan odgovor ${results.activeRow.ex.target === 1 ? '100%' : '0%'}.`,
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
    const solvedCount = solvedScenarios.length + (isScenarioSolved && !solvedScenarios.includes(scenario.id) ? 1 : 0);
    return (
      <QuizEngine
        title="Razina 2: Kako mreža uči?"
        questions={LEVEL_QUIZZES[2]}
        onCancel={() => setStage('lab')}
        onComplete={(correct, _total, quizScore) => {
          onComplete({
            activityScore: 100 + solvedCount * 50,
            bonusScore: solvedCount >= 2 ? 70 : solvedCount === 1 ? 35 : 0,
            quizScore,
            quizCorrect: correct,
          });
        }}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 animate-pop-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/70 bg-[#091124] px-5 py-4">
        <div>
          <p className="text-xs font-medium text-violet-300">
            Razina 2 · Istraživač · Kako mreža uči?
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-bold text-white">{scenario.title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-900/90 p-1 border border-slate-700/70">
            {LEVEL2_SCENARIOS.map((sc, i) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => loadScenario(i)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scenarioIdx === i ? 'bg-violet-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Misija {i + 1}
                {solvedScenarios.includes(sc.id) ? ' ✓' : ''}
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

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Visualization + Examples table */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-200 max-w-xl leading-relaxed">{scenario.story}</p>
              <button
                type="button"
                onClick={() => setIsAnimating((a) => !a)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400"
              >
                {isAnimating ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                {isAnimating ? 'Pauza' : 'Pokreni'}
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#060c1d] p-2">
              <NeuralDiagramSvg
                inputActivations={[results.activeRow.ex.inputs[0], results.activeRow.ex.inputs[1]]}
                hiddenActivations={[
                  Math.max(0.05, Math.min(0.95, 0.5 + (results.activeRow.ex.inputs[0] * w1) / 8)),
                  Math.max(0.05, Math.min(0.95, 0.5 + (results.activeRow.ex.inputs[1] * w2) / 8)),
                ]}
                outputActivations={[results.activeRow.activation]}
                inputLabels={scenario.inputLabels}
                hiddenLabels={['Doprinos 1', 'Doprinos 2']}
                outputLabels={['Predviđanje']}
                weightsIH={[
                  [w1, 0],
                  [0, w2],
                ]}
                weightsHO={[[1, 1]]}
                showWeights
                isAnimating={isAnimating}
                reducedMotion={reducedMotion}
                height={240}
              />
            </div>

            {/* Interactive example comparison table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2 font-medium">Primjer (klikni za prikaz)</th>
                    <th className="py-2 px-2 font-medium">Točno</th>
                    <th className="py-2 px-2 font-medium">Predviđanje</th>
                    <th className="py-2 pl-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {results.rows.map((r, i) => (
                    <tr
                      key={r.ex.label}
                      onClick={() => setActiveExampleIdx(i)}
                      className={`cursor-pointer transition-colors ${
                        activeExampleIdx === i ? 'bg-violet-500/15' : 'hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-2.5 pr-2 font-sans text-slate-200">{r.ex.label}</td>
                      <td className="py-2.5 px-2 text-slate-300">{r.ex.target === 1 ? 'DA (1)' : 'NE (0)'}</td>
                      <td className="py-2.5 px-2 text-cyan-300">{(r.activation * 100).toFixed(0)}%</td>
                      <td className="py-2.5 pl-2 text-right font-sans">
                        <span className={r.ok ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {r.ok ? '✓ Točno' : '× Pogreška'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Weight sliders + before/after + step learning */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Podesi parametre mreže</h3>
              <button
                type="button"
                onClick={() => {
                  setBeforeSnapshot({ loss: results.avgLoss, w1, w2, bias });
                  labSound.playClick();
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-cyan-400"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Spremi "prije"
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="l2-w1" className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                  <span>Težina w₁ · {scenario.inputLabels[0]}</span>
                  <span className={`font-mono ${w1 >= 0 ? 'text-cyan-300' : 'text-rose-300'}`}>
                    {w1 >= 0 ? `+${w1.toFixed(2)}` : w1.toFixed(2)}
                  </span>
                </label>
                <input
                  id="l2-w1"
                  type="range"
                  min={-5}
                  max={5}
                  step={0.1}
                  value={w1}
                  onChange={(e) => {
                    setW1(parseFloat(e.target.value));
                    markIfSolved();
                  }}
                  className="lab-slider w-full"
                />
              </div>

              <div>
                <label htmlFor="l2-w2" className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                  <span>Težina w₂ · {scenario.inputLabels[1]}</span>
                  <span className={`font-mono ${w2 >= 0 ? 'text-cyan-300' : 'text-rose-300'}`}>
                    {w2 >= 0 ? `+${w2.toFixed(2)}` : w2.toFixed(2)}
                  </span>
                </label>
                <input
                  id="l2-w2"
                  type="range"
                  min={-5}
                  max={5}
                  step={0.1}
                  value={w2}
                  onChange={(e) => {
                    setW2(parseFloat(e.target.value));
                    markIfSolved();
                  }}
                  className="lab-slider w-full"
                />
              </div>

              <div>
                <label htmlFor="l2-bias" className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                  <span>Pristranost (bias)</span>
                  <span className="font-mono text-violet-300">
                    {bias >= 0 ? `+${bias.toFixed(2)}` : bias.toFixed(2)}
                  </span>
                </label>
                <input
                  id="l2-bias"
                  type="range"
                  min={-4}
                  max={4}
                  step={0.1}
                  value={bias}
                  onChange={(e) => {
                    setBias(parseFloat(e.target.value));
                    markIfSolved();
                  }}
                  className="lab-slider w-full"
                />
              </div>
            </div>

            {/* Live error & before/after comparison */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Prosječna pogreška</div>
                <div
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    results.avgLoss < 0.15 ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {results.avgLoss.toFixed(3)}
                </div>
                <div className="text-[11px] text-slate-400">Cilj: &lt; 0,150</div>
              </div>
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-3">
                <div className="text-[11px] text-slate-400">Usporedba prije / sada</div>
                {beforeSnapshot ? (
                  <div className="mt-1 font-mono text-sm tabular-nums text-white">
                    <span className="text-slate-400">{beforeSnapshot.loss.toFixed(3)}</span>
                    <span className="mx-1.5 text-cyan-400">→</span>
                    <span className={results.avgLoss < beforeSnapshot.loss ? 'text-emerald-400 font-bold' : 'text-rose-300'}>
                      {results.avgLoss.toFixed(3)}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-xs text-slate-400">Klikni "Spremi prije" ili korak učenja</div>
                )}
              </div>
            </div>

            {isScenarioSolved ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-3 text-xs sm:text-sm font-semibold text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>Izvrsno! Pogreška je ispod 0,15 i svi primjeri su točni!</span>
              </div>
            ) : (
              <p className="text-xs text-slate-400">{scenario.hint}</p>
            )}

            {/* Training step buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => performLearningStep(5)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
              >
                <TrendingDown className="h-4 w-4" aria-hidden="true" />
                Korak učenja (×5)
              </button>
              <button
                type="button"
                onClick={() => performLearningStep(35)}
                className="flex-1 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 py-2.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 whitespace-nowrap"
              >
                Auto-treniraj
              </button>
              <button
                type="button"
                onClick={() => loadScenario(scenarioIdx)}
                aria-label="Resetiraj scenarij"
                className="rounded-xl border border-slate-700 px-3 py-2.5 text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Gemini explanation button */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <button
                type="button"
                onClick={askAiExplain}
                disabled={aiLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                {aiLoading ? 'Analiziram tvoj model…' : 'Objasni rezultat (AI)'}
              </button>
              {aiNote && (
                <p className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3 text-xs leading-relaxed text-slate-200">
                  {aiNote}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              markIfSolved();
              setStage('quiz');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <span>Na provjeru znanja (5 pitanja)</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
