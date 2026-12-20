import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { LEVEL1_NODES, LEVEL_QUIZZES, type Level1BuildNode } from '../engine/gameData';
import { forwardPass, type NetworkState } from '../engine/neuralNetwork';
import { labSound } from '../engine/sound';
import type { Lab3DNetworkSnapshot } from '../three/NeuralLabScene';
import { NeuralDiagramSvg } from './NeuralDiagramSvg';
import { QuizEngine } from './QuizEngine';

interface Level1ViewProps {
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

const LAYER_TARGETS: { id: 'input' | 'hidden' | 'output'; label: string; hint: string; color: string }[] = [
  { id: 'input', label: 'Ulazni sloj', hint: 'Prima brojeve iz okoline', color: 'border-cyan-500/45 bg-cyan-500/5' },
  { id: 'hidden', label: 'Skriveni sloj', hint: 'Spaja i obrađuje uzorke', color: 'border-violet-500/45 bg-violet-500/5' },
  { id: 'output', label: 'Izlazni sloj', hint: 'Daje konačno predviđanje', color: 'border-emerald-500/45 bg-emerald-500/5' },
];

const DEMO_NET: NetworkState = {
  inputSize: 2,
  hiddenSize: 2,
  outputSize: 1,
  weightsIH: [
    [1.6, 2.2],
    [-1.5, 1.8],
  ],
  biasH: [-0.8, -0.3],
  weightsHO: [[2.4, 1.4]],
  biasO: [-1.7],
  epoch: 0,
  learningRate: 0.5,
};

export function Level1View({
  reducedMotion,
  onNetworkSync,
  onUpdateContext,
  onComplete,
  onBackToHub,
}: Level1ViewProps) {
  const [stage, setStage] = useState<'sort' | 'connect' | 'quiz'>('sort');

  // Step 1: Layer sorting state
  const [placements, setPlacements] = useState<Record<string, 'input' | 'hidden' | 'output'>>({});
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(LEVEL1_NODES[0].id);
  const [sortChecked, setSortChecked] = useState(false);
  const [sortMistakes, setSortMistakes] = useState(0);

  // Step 2: Connect & activate state
  const [connections, setConnections] = useState<Record<string, boolean>>({
    'i0-h0': true,
    'i0-h1': false,
    'i1-h0': false,
    'i1-h1': true,
    'h0-o0': false,
    'h1-o0': false,
  });
  const [inTemp, setInTemp] = useState(0.35);
  const [inClouds, setInClouds] = useState(0.8);
  const [isAnimating, setIsAnimating] = useState(true);
  const [inspectedNeuron, setInspectedNeuron] = useState<{
    layer: 'input' | 'hidden' | 'output';
    index: number;
  } | null>({ layer: 'hidden', index: 0 });
  const [activityScore, setActivityScore] = useState(0);
  const [bonusScore, setBonusScore] = useState(0);

  const selectedNode: Level1BuildNode | undefined = LEVEL1_NODES.find((n) => n.id === selectedNodeId);

  const allPlaced = LEVEL1_NODES.every((n) => Boolean(placements[n.id]));
  const correctSortCount = LEVEL1_NODES.filter((n) => placements[n.id] === n.correctLayer).length;

  const activeWeightsIH = useMemo(() => {
    return [
      [
        connections['i0-h0'] ? DEMO_NET.weightsIH[0][0] : 0,
        connections['i1-h0'] ? DEMO_NET.weightsIH[0][1] : 0,
      ],
      [
        connections['i0-h1'] ? DEMO_NET.weightsIH[1][0] : 0,
        connections['i1-h1'] ? DEMO_NET.weightsIH[1][1] : 0,
      ],
    ];
  }, [connections]);

  const activeWeightsHO = useMemo(() => {
    return [
      [
        connections['h0-o0'] ? DEMO_NET.weightsHO[0][0] : 0,
        connections['h1-o0'] ? DEMO_NET.weightsHO[0][1] : 0,
      ],
    ];
  }, [connections]);

  const fwd = useMemo(() => {
    const dynNet: NetworkState = {
      ...DEMO_NET,
      weightsIH: activeWeightsIH,
      weightsHO: activeWeightsHO,
    };
    return forwardPass(dynNet, [inTemp, inClouds]);
  }, [inTemp, inClouds, activeWeightsIH, activeWeightsHO]);

  useEffect(() => {
    onNetworkSync({
      inputActivations: [inTemp, inClouds],
      hiddenActivations: fwd.hidden,
      outputActivations: fwd.outputs,
      weightsIH: activeWeightsIH,
      weightsHO: activeWeightsHO,
    });
    onUpdateContext(
      `Razina 1 (Upoznaj neurone), korak: ${stage}. Ulazi: temp=${inTemp.toFixed(2)}, naoblaka=${inClouds.toFixed(2)}, procjena kiše=${(fwd.outputs[0] * 100).toFixed(0)}%.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inTemp, inClouds, activeWeightsIH, activeWeightsHO, fwd, stage]);

  const connectedCount = Object.values(connections).filter(Boolean).length;
  const outputConnected = connections['h0-o0'] && connections['h1-o0'];
  const networkComplete = connectedCount === 6;

  const placeNode = (nodeId: string, layer: 'input' | 'hidden' | 'output') => {
    labSound.playConnect();
    setPlacements((prev) => ({ ...prev, [nodeId]: layer }));
    setSortChecked(false);
  };

  const checkSort = () => {
    setSortChecked(true);
    if (correctSortCount === LEVEL1_NODES.length) {
      labSound.playCorrect();
      const bonus = sortMistakes === 0 ? 40 : 15;
      setActivityScore((s) => Math.max(s, 90));
      setBonusScore((b) => Math.max(b, bonus));
    } else {
      labSound.playWrong();
      setSortMistakes((m) => m + 1);
    }
  };

  const toggleConnection = (key: string) => {
    labSound.playConnect();
    setConnections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const connectAll = () => {
    labSound.playSignalPulse();
    setConnections({
      'i0-h0': true,
      'i0-h1': true,
      'i1-h0': true,
      'i1-h1': true,
      'h0-o0': true,
      'h1-o0': true,
    });
  };

  const resetPlayground = () => {
    labSound.playClick();
    setInTemp(0.35);
    setInClouds(0.8);
    setConnections({
      'i0-h0': true,
      'i0-h1': false,
      'i1-h0': false,
      'i1-h1': true,
      'h0-o0': false,
      'h1-o0': false,
    });
  };

  const goToQuizFromConnect = () => {
    labSound.playClick();
    setActivityScore((s) => Math.max(s, networkComplete ? 180 : 140));
    if (networkComplete) {
      setBonusScore((b) => Math.max(b, 60));
    }
    setStage('quiz');
  };

  const neuronExplanation = (() => {
    if (!inspectedNeuron) return null;
    if (inspectedNeuron.layer === 'input') {
      return inspectedNeuron.index === 0
        ? {
            title: 'Ulazni neuron 1 · Temperatura',
            text: `Trenutna vrijednost: ${inTemp.toFixed(2)}. Ulazni neuron ne računa odluku — samo pretvara temperaturu u broj između 0 i 1 i šalje ga dalje.`,
          }
        : {
            title: 'Ulazni neuron 2 · Naoblaka',
            text: `Trenutna vrijednost: ${inClouds.toFixed(2)}. Što je veći broj, to su oblaci gušći.`,
          };
    }
    if (inspectedNeuron.layer === 'hidden') {
      return {
        title: `Skriveni neuron ${inspectedNeuron.index + 1} · Obrada uzorka`,
        text: `Aktivacija: ${fwd.hidden[inspectedNeuron.index].toFixed(2)}. On prima brojeve iz ulaza, množi ih s težinama veza, dodaje prag i pretvara zbroj u signal od 0 do 1.`,
      };
    }
    return {
      title: 'Izlazni neuron · Procjena kiše',
      text: `Konačni rezultat: ${(fwd.outputs[0] * 100).toFixed(0)}%. Kada su svi skriveni neuroni spojeni na izlaz, mreža daje precizniju procjenu!`,
    };
  })();

  if (stage === 'quiz') {
    return (
      <div className="space-y-4">
        <QuizEngine
          title="Razina 1: Upoznaj neurone"
          questions={LEVEL_QUIZZES[1]}
          onCancel={() => setStage('connect')}
          onComplete={(correct, _total, quizScore) => {
            onComplete({
              activityScore: Math.max(activityScore, 140),
              bonusScore,
              quizScore,
              quizCorrect: correct,
            });
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 animate-pop-in">
      {/* Level header & step switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/70 bg-[#091124] px-5 py-4">
        <div>
          <p className="text-xs font-medium text-cyan-300">
            Razina 1 · Početnik · Upoznaj neurone
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
            {stage === 'sort' ? '1. Razvrstaj neurone u slojeve' : '2. Spoji mrežu i pokreni signal'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-900/90 p-1 border border-slate-700/70">
            <button
              type="button"
              onClick={() => setStage('sort')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                stage === 'sort' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              1. Slojevi
            </button>
            <button
              type="button"
              onClick={() => setStage('connect')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                stage === 'connect' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              2. Poveži i testiraj
            </button>
            <button
              type="button"
              onClick={() => setStage('quiz')}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              3. Kviz (5)
            </button>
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

      {stage === 'sort' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-5 rounded-2xl border border-slate-700/70 bg-[#091124] p-5">
            <div>
              <p className="text-sm text-slate-200 leading-relaxed">
                Klikni na karticu neurona ili je povuci u odgovarajući sloj. Ako nisi siguran/na što radi, klikni karticu da vidiš opis desno!
              </p>
            </div>

            {/* Unplaced neuron cards */}
            <div className="flex flex-wrap gap-2.5">
              {LEVEL1_NODES.map((node) => {
                const placedLayer = placements[node.id];
                const isSelected = selectedNodeId === node.id;
                const isWrongAfterCheck = sortChecked && placedLayer && placedLayer !== node.correctLayer;
                return (
                  <button
                    key={node.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', node.id);
                      setSelectedNodeId(node.id);
                    }}
                    onClick={() => {
                      labSound.playClick();
                      setSelectedNodeId(node.id);
                    }}
                    className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                      isWrongAfterCheck
                        ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                        : isSelected
                        ? 'border-cyan-300 bg-cyan-500/20 text-white'
                        : placedLayer
                        ? 'border-slate-700 bg-slate-800/60 text-slate-300'
                        : 'border-slate-600 bg-slate-900 text-white hover:border-cyan-400 cursor-grab'
                    }`}
                  >
                    {node.label}
                    {placedLayer && (
                      <span className="ml-2 text-[11px] font-normal text-cyan-300">
                        ({placedLayer === 'input' ? 'Ulaz' : placedLayer === 'hidden' ? 'Skriveni' : 'Izlaz'})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Layer drop zones */}
            <div className="grid gap-4 sm:grid-cols-3">
              {LAYER_TARGETS.map((layer) => {
                const itemsHere = LEVEL1_NODES.filter((n) => placements[n.id] === layer.id);
                return (
                  <div
                    key={layer.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain');
                      if (id) placeNode(id, layer.id);
                    }}
                    className={`flex min-h-[175px] flex-col rounded-xl border border-dashed p-4 ${layer.color}`}
                  >
                    <h3 className="font-display text-sm font-bold text-white">{layer.label}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{layer.hint}</p>

                    <div className="mt-3 flex-1 space-y-2">
                      {itemsHere.map((node) => {
                        const isCorrect = sortChecked && node.correctLayer === layer.id;
                        const isWrong = sortChecked && node.correctLayer !== layer.id;
                        return (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => setSelectedNodeId(node.id)}
                            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                                : isWrong
                                ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                                : 'border-slate-600/80 bg-slate-900/90 text-white'
                            }`}
                          >
                            <span>{node.label}</span>
                            <span>{isCorrect ? '✓' : isWrong ? '!' : ''}</span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedNodeId && placements[selectedNodeId] !== layer.id && (
                      <button
                        type="button"
                        onClick={() => placeNode(selectedNodeId, layer.id)}
                        className="mt-3 w-full rounded-lg border border-slate-600/80 bg-slate-900/80 py-1.5 text-xs font-medium text-cyan-200 hover:border-cyan-400 transition-colors"
                      >
                        Postavi "{selectedNode?.label}" ovdje
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {sortChecked && (
              <div
                className={`rounded-xl border p-4 text-sm ${
                  correctSortCount === LEVEL1_NODES.length
                    ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-100'
                    : 'border-amber-400/60 bg-amber-500/10 text-amber-100'
                }`}
              >
                {correctSortCount === LEVEL1_NODES.length ? (
                  <p className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                    Odlično! Svih 5 neurona je u pravom sloju (+90 bodova)! Sada ih poveži u sljedećem koraku.
                  </p>
                ) : (
                  <p>
                    Točno razvrstano: <strong>{correctSortCount}/5</strong>. Pogledaj crveno označene kartice — provjeri njihov opis na desnoj strani i pokušaj ponovno!
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPlacements({});
                  setSortChecked(false);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Resetiraj
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!allPlaced}
                  onClick={checkSort}
                  className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-45"
                >
                  Provjeri slojeve ({Object.keys(placements).length}/5)
                </button>
                <button
                  type="button"
                  onClick={() => setStage('connect')}
                  className="flex items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/20"
                >
                  <span>Poveži mrežu</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Right concept inspector */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-3">
              <p className="text-xs font-medium text-violet-300">Kartica neurona</p>
              {selectedNode ? (
                <>
                  <h3 className="font-display text-xl font-bold text-white">{selectedNode.label}</h3>
                  <p className="text-sm text-slate-200 leading-relaxed">{selectedNode.description}</p>
                  <p className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-3 text-xs text-slate-300 leading-relaxed">
                    {selectedNode.funFact}
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400">Odaberi karticu neurona da vidiš njegovu ulogu.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-2 text-sm text-slate-300">
              <h4 className="font-display text-sm font-bold text-white">Zapamti!</h4>
              <p className="leading-relaxed">
                Umjetni neuron nije maleni mozak — to je jednostavan matematički blok koji prima brojeve, množi ih s težinama i prosljeđuje jedan novi broj dalje.
              </p>
            </div>
          </div>
        </div>
      )}

      {stage === 'connect' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Interactive SVG diagram stage */}
          <div className="lg:col-span-8 space-y-4 rounded-2xl border border-slate-700/70 bg-[#091124] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Aktivne veze: <span className="font-mono text-cyan-300">{connectedCount}/6</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Cijan = pozitivna težina (pojačava signal) · Crvena = negativna težina (koči signal)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAnimating((a) => !a)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400"
                >
                  {isAnimating ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                  {isAnimating ? 'Pauza' : 'Pokreni'}
                </button>
                <button
                  type="button"
                  onClick={resetPlayground}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Resetiraj
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#060c1d] p-2">
              <NeuralDiagramSvg
                inputActivations={[inTemp, inClouds]}
                hiddenActivations={fwd.hidden}
                outputActivations={fwd.outputs}
                inputLabels={['Temperatura', 'Naoblaka']}
                hiddenLabels={['Obrada A', 'Obrada B']}
                outputLabels={['Procjena kiše']}
                weightsIH={activeWeightsIH}
                weightsHO={activeWeightsHO}
                isAnimating={isAnimating}
                reducedMotion={reducedMotion}
                selectedNeuron={inspectedNeuron}
                onSelectNeuron={(layer, index) => {
                  labSound.playClick();
                  setInspectedNeuron({ layer, index });
                }}
              />
            </div>

            {/* Connection toggle switches */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  Uključi ili isključi veze između neurona:
                </p>
                <button
                  type="button"
                  onClick={connectAll}
                  className="flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Spoji sve veze
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { key: 'i0-h0', label: 'Temp → Obrada A' },
                  { key: 'i0-h1', label: 'Temp → Obrada B' },
                  { key: 'i1-h0', label: 'Oblaci → Obrada A' },
                  { key: 'i1-h1', label: 'Oblaci → Obrada B' },
                  { key: 'h0-o0', label: 'Obrada A → Izlaz' },
                  { key: 'h1-o0', label: 'Obrada B → Izlaz' },
                ].map((c) => {
                  const on = connections[c.key];
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => toggleConnection(c.key)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        on
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                          : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      {on ? '● ' : '○ '}
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right controls & inspector */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-white">Isprobaj ulazne signale</h3>

              <div>
                <label htmlFor="l1-temp" className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                  <span>Temperatura</span>
                  <span className="font-mono text-cyan-300">{(inTemp * 100).toFixed(0)}%</span>
                </label>
                <input
                  id="l1-temp"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={inTemp}
                  onChange={(e) => setInTemp(parseFloat(e.target.value))}
                  className="lab-slider w-full"
                />
              </div>

              <div>
                <label htmlFor="l1-clouds" className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                  <span>Naoblaka</span>
                  <span className="font-mono text-cyan-300">{(inClouds * 100).toFixed(0)}%</span>
                </label>
                <input
                  id="l1-clouds"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={inClouds}
                  onChange={(e) => setInClouds(parseFloat(e.target.value))}
                  className="lab-slider w-full"
                />
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-center">
                <div className="text-xs text-emerald-200">Procijenjena vjerojatnost kiše</div>
                <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-white">
                  {(fwd.outputs[0] * 100).toFixed(0)}%
                </div>
                <div className="mt-1 text-xs text-slate-300">
                  {outputConnected
                    ? 'Obje grane šalju signal do izlaza!'
                    : 'Spoji i "Obrada A → Izlaz" i "Obrada B → Izlaz".'}
                </div>
              </div>
            </div>

            {neuronExplanation && (
              <div className="rounded-2xl border border-violet-500/30 bg-[#091124] p-5 space-y-2">
                <p className="text-xs font-medium text-violet-300">Inspektor neurona (klikni bilo koji krug)</p>
                <h4 className="font-display text-sm font-bold text-white">{neuronExplanation.title}</h4>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{neuronExplanation.text}</p>
              </div>
            )}

            <button
              type="button"
              onClick={goToQuizFromConnect}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              <span>Na provjeru znanja (5 pitanja)</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
