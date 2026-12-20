import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  computeDecisionBoundary,
  createNetwork,
  DATASETS,
  evaluateNetwork,
  trainEpochs,
  type DataSample,
  type NetworkState,
} from '../engine/neuralNetwork';
import { labSound } from '../engine/sound';
import type { Lab3DNetworkSnapshot } from '../three/NeuralLabScene';

interface FinalMissionViewProps {
  onNetworkSync: (snap: Lab3DNetworkSnapshot) => void;
  onUpdateContext: (ctx: string) => void;
  onComplete: (score: number) => void;
  onBackToHub: () => void;
}

export function FinalMissionView({
  onNetworkSync,
  onUpdateContext,
  onComplete,
  onBackToHub,
}: FinalMissionViewProps) {
  const dataset = DATASETS.coral;
  const [samples, setSamples] = useState<DataSample[]>(() => dataset.samples.map((s) => ({ ...s })));
  const [fixedOutlier, setFixedOutlier] = useState(false);
  const [network, setNetwork] = useState<NetworkState>(() => createNetwork(2, 4, 1, 0.9, 55));
  const [isTraining, setIsTraining] = useState(false);
  const [reflectionChoice, setReflectionChoice] = useState<number | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isTraining) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setNetwork((prev) => {
        const res = trainEpochs(prev, samples, 8);
        if (res.network.epoch >= 220) setIsTraining(false);
        return res.network;
      });
    }, 100);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTraining, samples]);

  const trainEval = useMemo(() => evaluateNetwork(network, samples), [network, samples]);
  const testEval = useMemo(() => evaluateNetwork(network, dataset.testSamples), [network, dataset.testSamples]);
  const boundary = useMemo(() => computeDecisionBoundary(network, 14), [network]);

  useEffect(() => {
    onNetworkSync({
      inputActivations: [0.35, 0.4],
      hiddenActivations: [
        Math.min(1, 0.3 + trainEval.accuracy * 0.7),
        Math.min(1, 0.25 + testEval.accuracy * 0.75),
        Math.max(0.15, 1 - trainEval.loss),
        Math.min(1, 0.2 + trainEval.accuracy * 0.8),
      ],
      outputActivations: [trainEval.accuracy],
      weightsIH: network.weightsIH,
      weightsHO: network.weightsHO,
      isTraining,
    });
    onUpdateContext(
      `Završna misija (Koraljni greben), korak ${step}/3. Pogrešna oznaka ispravljena: ${fixedOutlier ? 'da' : 'ne'}. Točnost učenja: ${(trainEval.accuracy * 100).toFixed(0)}%, točnost testa: ${(testEval.accuracy * 100).toFixed(0)}%.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network, trainEval.accuracy, testEval.accuracy, isTraining, step, fixedOutlier]);

  const toggleSampleLabel = (id: string) => {
    labSound.playConnect();
    setSamples((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextLabel: 0 | 1 = s.label === 0 ? 1 : 0;
        if (s.mislabeled && nextLabel === 0) {
          setFixedOutlier(true);
          labSound.playCorrect();
        } else if (s.mislabeled && nextLabel === 1) {
          setFixedOutlier(false);
        }
        return { ...s, label: nextLabel };
      })
    );
  };

  const canFinish = reflectionChoice === 1;

  const finishMission = () => {
    let score = 150;
    if (fixedOutlier) score += 80;
    if (trainEval.accuracy >= 0.85) score += 60;
    if (testEval.accuracy >= 0.75) score += 60;
    if (reflectionChoice === 1) score += 50;
    labSound.playBadgeFanfare();
    onComplete(score);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 animate-pop-in">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-500/40 bg-[#091124] px-5 py-4">
        <div>
          <p className="text-xs font-medium text-rose-300">Završna misija · Koraljni greben</p>
          <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
            Misija: Postani AI stručnjak!
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-900 p-1 border border-slate-700/70">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStep(n as 1 | 2 | 3)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  step === n ? 'bg-rose-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Korak {n}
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

      {step === 1 && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              1. Pronađi i ispravi pogrešan podatak
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Morska biologinja primijetila je da AI ponekad proglašava zdrav, hladan i čist dio grebena "ugroženim". Pronađi na karti usamljenu crvenu točku među zelenima i ispravi joj oznaku!
            </p>
            <svg viewBox="0 0 280 280" className="w-full h-auto rounded-xl border border-slate-800 bg-[#060c1d]" role="img" aria-label="Karta mjerenja koraljnog grebena">
              {boundary.map((row, r) =>
                row.map((prob, c) => {
                  const size = 280 / boundary.length;
                  return (
                    <rect
                      key={`${r}-${c}`}
                      x={c * size}
                      y={r * size}
                      width={size + 0.5}
                      height={size + 0.5}
                      fill={prob >= 0.5 ? '#f43f5e' : '#10b981'}
                      fillOpacity={0.08 + Math.abs(prob - 0.5) * 0.25}
                    />
                  );
                })
              )}
              {samples.map((s) => (
                <g
                  key={s.id}
                  onClick={() => toggleSampleLabel(s.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <circle
                    cx={s.inputs[0] * 280}
                    cy={(1 - s.inputs[1]) * 280}
                    r={s.mislabeled ? 9 : 6.5}
                    fill={s.label === 0 ? '#10b981' : '#f43f5e'}
                    stroke={s.mislabeled && s.label === 1 ? '#fde047' : '#ffffff'}
                    strokeWidth={s.mislabeled ? 2.4 : 1.6}
                  />
                </g>
              ))}
            </svg>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>X: Temperatura mora →</span>
              <span>↑ Y: Kiselost mora</span>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-700/70 bg-[#091124] p-5 flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-white">Tablica mjerenja (klikni za zamjenu oznake)</h4>
              {fixedOutlier && (
                <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Greška pronađena!
                </span>
              )}
            </div>
            <div className="lab-scroll max-h-[340px] overflow-y-auto divide-y divide-slate-800/80 pr-1">
              {samples.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2 text-xs sm:text-sm">
                  <div>
                    <div className="font-medium text-slate-100">{s.name}</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      temp {(s.inputs[0] * 100).toFixed(0)}% · kiselost {(s.inputs[1] * 100).toFixed(0)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSampleLabel(s.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      s.label === 0
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {s.label === 0 ? 'Zdrav' : 'Ugrožen'}
                  </button>
                </div>
              ))}
            </div>

            {fixedOutlier ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-3 text-xs sm:text-sm text-emerald-100">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>Bravo! Pronašao/la si pogrešno označeni senzor #08. Sada podaci daju jasnu sliku za treniranje!</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>Savjet: potraži "Oznaka senzora #08" s niskom temperaturom i niskom kiselošću.</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setStep(2)}
              className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <span>Nastavi na treniranje modela</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">2. Istreniraj model za greben</h3>
            <p className="text-sm text-slate-300">
              Pokreni pravo treniranje na podacima koje si provjerio/la i postigni visoku točnost na novim sektorima mora!
            </p>
            <svg viewBox="0 0 280 280" className="w-full h-auto rounded-xl border border-slate-800 bg-[#060c1d]">
              {boundary.map((row, r) =>
                row.map((prob, c) => {
                  const size = 280 / boundary.length;
                  return (
                    <rect
                      key={`${r}-${c}`}
                      x={c * size}
                      y={r * size}
                      width={size + 0.5}
                      height={size + 0.5}
                      fill={prob >= 0.5 ? '#f43f5e' : '#10b981'}
                      fillOpacity={0.14 + Math.abs(prob - 0.5) * 0.85}
                    />
                  );
                })
              )}
              {samples.map((s) => (
                <circle
                  key={s.id}
                  cx={s.inputs[0] * 280}
                  cy={(1 - s.inputs[1]) * 280}
                  r="6"
                  fill={s.label === 0 ? '#10b981' : '#f43f5e'}
                  stroke="#ffffff"
                  strokeWidth="1.6"
                />
              ))}
            </svg>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-700/70 bg-[#091124] p-5 flex flex-col space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
                <div className="text-[11px] text-slate-400">Epoha</div>
                <div className="font-mono text-2xl font-bold text-white tabular-nums">{network.epoch}</div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
                <div className="text-[11px] text-slate-400">Točnost (učenje)</div>
                <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                  {(trainEval.accuracy * 100).toFixed(0)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
                <div className="text-[11px] text-slate-400">Novi sektori</div>
                <div className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                  {testEval.correct}/{testEval.total}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIsTraining((t) => !t)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
              >
                {isTraining ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {isTraining ? 'Zaustavi' : 'Pokreni treniranje'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTraining(false);
                  setNetwork(createNetwork(2, 4, 1, 0.9, 55));
                }}
                aria-label="Resetiraj model"
                className="rounded-xl border border-slate-700 px-4 py-3 text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2 text-sm">
              <div className="font-semibold text-white">Provjera na neviđenim sektorima mora:</div>
              {testEval.predictions.map((p) => (
                <div key={p.sample.id} className="flex items-center justify-between text-xs sm:text-sm font-mono">
                  <span className="font-sans text-slate-300">{p.sample.name}</span>
                  <span className={p.correct ? 'text-emerald-400' : 'text-rose-400'}>
                    {p.predicted === 0 ? 'Zdrav' : 'Ugrožen'} ({(p.probability * 100).toFixed(0)}%) {p.correct ? '✓' : '×'}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsTraining(false);
                setStep(3);
              }}
              className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <span>Završno pitanje istraživača</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-700/70 bg-[#0b1328]/95 p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-rose-300">Korak 3 od 3 · Kritičko razmišljanje</p>
            <h3 className="mt-1 font-display text-xl font-bold text-white">
              Zašto je bilo važno pronaći i ispraviti pogrešno označeni senzor #08 prije treniranja modela?
            </h3>
          </div>

          <div className="grid gap-3">
            {[
              'Nije važno, jer umjetna inteligencija sama zna kada je čovjek pogriješio.',
              'AI uči isključivo iz primjera koje mu damo — pogrešni podaci uče mrežu krivim odlukama i smanjuju pouzdanost.',
              'Zato da dijagram ima više zelenih boja od crvenih.',
            ].map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  labSound.playClick();
                  setReflectionChoice(idx);
                }}
                className={`rounded-xl border px-4 py-3.5 text-left text-sm sm:text-base transition-colors ${
                  reflectionChoice === idx
                    ? idx === 1
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                      : 'border-rose-400 bg-rose-500/15 text-rose-100'
                    : 'border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-500'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          {reflectionChoice !== null && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                reflectionChoice === 1
                  ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-100'
                  : 'border-amber-400/60 bg-amber-500/10 text-amber-100'
              }`}
            >
              {reflectionChoice === 1
                ? 'Upravo tako! Kvaliteta podataka jednako je važna kao i arhitektura mreže. Pravi AI stručnjaci uvijek provjeravaju svoje podatke!'
                : 'Pokušaj još jednom: razmisli odakle mreža uopće saznaje što je "zdrav", a što "ugrožen" greben.'}
            </div>
          )}

          <button
            type="button"
            disabled={!canFinish}
            onClick={finishMission}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
          >
            <Award className="h-5 w-5" aria-hidden="true" />
            <span>Osvoji certifikat i završi misiju!</span>
          </button>
        </div>
      )}
    </div>
  );
}
