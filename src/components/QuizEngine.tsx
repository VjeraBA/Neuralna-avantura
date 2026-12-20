import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, SlidersHorizontal, XCircle } from 'lucide-react';
import type { QuizQuestion } from '../engine/gameData';
import { computeSingleNeuron } from '../engine/neuralNetwork';
import { labSound } from '../engine/sound';

interface QuizEngineProps {
  title: string;
  questions: QuizQuestion[];
  onComplete: (correctCount: number, totalCount: number, scoreEarned: number) => void;
  onCancel?: () => void;
}

export function QuizEngine({ title, questions, onComplete, onCancel }: QuizEngineProps) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [pickedItemId, setPickedItemId] = useState<string | null>(null);
  const [expWeight, setExpWeight] = useState<number>(0);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const q = questions[index];

  // Reset per-question interactive state cleanly when advancing
  const loadQuestion = (nextIdx: number) => {
    const nextQ = questions[nextIdx];
    setIndex(nextIdx);
    setSelectedChoice(null);
    setMapping({});
    setPickedItemId(null);
    setSubmitted(false);
    setIsCorrect(false);
    if (nextQ && nextQ.type === 'experiment') {
      setExpWeight(nextQ.initialWeight);
    }
  };

  // Initialize experiment weight for question 0 on first render
  const effectiveExpWeight = useMemo(() => {
    if (q.type === 'experiment') {
      return expWeight;
    }
    return 0;
  }, [q, expWeight]);

  // Ensure initial weight when starting on an experiment question
  const currentExperiment = q.type === 'experiment'
    ? computeSingleNeuron([q.inputValue], [effectiveExpWeight], q.bias)
    : null;

  const canCheck = (() => {
    if (submitted) return false;
    if (q.type === 'multiple-choice' || q.type === 'prediction') return selectedChoice !== null;
    if (q.type === 'drag-drop') return Object.keys(mapping).length === q.targets.length;
    return true;
  })();

  const handleCheck = () => {
    if (submitted) return;
    let ok = false;
    if (q.type === 'multiple-choice' || q.type === 'prediction') {
      ok = selectedChoice === q.correctIndex;
    } else if (q.type === 'drag-drop') {
      ok = q.targets.every((t) => mapping[t.id] === q.correctMapping[t.id]);
    } else if (q.type === 'experiment' && currentExperiment) {
      ok =
        currentExperiment.activation >= q.targetMin &&
        currentExperiment.activation <= q.targetMax;
    }

    setSubmitted(true);
    setIsCorrect(ok);
    if (ok) {
      setCorrectCount((c) => c + 1);
      labSound.playCorrect();
    } else {
      labSound.playWrong();
    }
  };

  const handleNext = () => {
    if (index + 1 < questions.length) {
      loadQuestion(index + 1);
    } else {
      const score = correctCount * 30;
      onComplete(correctCount, questions.length, score);
    }
  };

  const assignItemToTarget = (targetId: string, itemId: string) => {
    if (submitted) return;
    labSound.playConnect();
    setMapping((prev) => {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v !== itemId && k !== targetId) cleaned[k] = v;
      }
      cleaned[targetId] = itemId;
      return cleaned;
    });
    setPickedItemId(null);
  };

  const clearTarget = (targetId: string) => {
    if (submitted) return;
    setMapping((prev) => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
  };

  const assignedItemIds = new Set(Object.values(mapping));

  return (
    <div className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-700/70 bg-[#0b1328]/95 p-5 sm:p-7 shadow-2xl animate-pop-in">
      {/* Header metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-300">
            Provjera znanja · Pitanje {index + 1} od {questions.length}
          </p>
          <h3 className="mt-1 font-display text-xl font-bold text-white">{title}</h3>
        </div>
        <div className="flex items-center gap-4 text-sm text-slate-300">
          <span className="font-mono tabular-nums">
            Točno: <strong className="text-emerald-400">{correctCount}</strong>/{index + (submitted ? 1 : 0)}
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Natrag na vježbu
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-cyan-400 transition-all duration-300"
          style={{ width: `${((index + (submitted ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      {/* Question prompt */}
      <div className="mt-6">
        <p className="text-xs text-slate-400 mb-2">
          {q.type === 'multiple-choice' && 'Višestruki izbor'}
          {q.type === 'drag-drop' && 'Povuci i ispusti ili klikni za spajanje'}
          {q.type === 'prediction' && 'Izazov predviđanja'}
          {q.type === 'experiment' && 'Interaktivni eksperiment'}
        </p>
        <h4 className="text-lg font-semibold leading-snug text-white">{q.prompt}</h4>
      </div>

      {/* Body per question type */}
      <div className="mt-5">
        {q.type === 'multiple-choice' && (
          <div className="grid gap-3">
            {q.options.map((opt, idx) => {
              const selected = selectedChoice === idx;
              const isRightOpt = submitted && idx === q.correctIndex;
              const isWrongSelected = submitted && selected && idx !== q.correctIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={submitted}
                  onClick={() => {
                    labSound.playClick();
                    setSelectedChoice(idx);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm sm:text-base transition-colors ${
                    isRightOpt
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                      : isWrongSelected
                      ? 'border-rose-400 bg-rose-500/15 text-rose-100'
                      : selected
                      ? 'border-cyan-400 bg-cyan-500/15 text-white'
                      : 'border-slate-700/80 bg-slate-900/60 text-slate-200 hover:border-slate-500 hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-xs font-semibold text-cyan-300">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'prediction' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-violet-500/30 bg-slate-900/80 p-4">
              <p className="text-sm text-slate-300 mb-3">{q.scenario}</p>
              <div className="grid gap-3 sm:grid-cols-3 text-sm font-mono tabular-nums">
                <div className="rounded-lg bg-slate-800/70 p-2.5">
                  <div className="text-[11px] font-sans text-cyan-300">Ulazi (x)</div>
                  {q.inputs.map((inp, i) => (
                    <div key={i} className="text-white mt-0.5">
                      {inp.label}: <strong>{inp.value.toFixed(1)}</strong>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-slate-800/70 p-2.5">
                  <div className="text-[11px] font-sans text-violet-300">Težine (w)</div>
                  {q.weights.map((w, i) => (
                    <div key={i} className="text-white mt-0.5">
                      {w.label}: <strong>{w.value >= 0 ? `+${w.value.toFixed(1)}` : w.value.toFixed(1)}</strong>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-slate-800/70 p-2.5">
                  <div className="text-[11px] font-sans text-emerald-300">Pristranost (bias)</div>
                  <div className="text-white mt-0.5">
                    b = <strong>{q.bias >= 0 ? `+${q.bias.toFixed(1)}` : q.bias.toFixed(1)}</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid gap-3">
              {q.options.map((opt, idx) => {
                const selected = selectedChoice === idx;
                const isRightOpt = submitted && idx === q.correctIndex;
                const isWrongSelected = submitted && selected && idx !== q.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitted}
                    onClick={() => {
                      labSound.playClick();
                      setSelectedChoice(idx);
                    }}
                    className={`rounded-xl border px-4 py-3 text-left text-sm sm:text-base transition-colors ${
                      isRightOpt
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                        : isWrongSelected
                        ? 'border-rose-400 bg-rose-500/15 text-rose-100'
                        : selected
                        ? 'border-cyan-400 bg-cyan-500/15 text-white'
                        : 'border-slate-700/80 bg-slate-900/60 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {q.type === 'drag-drop' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-400">
              Savjet: karticu možeš povući u prazno polje ili je kliknuti pa kliknuti ciljno polje.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {q.items.map((item) => {
                const used = assignedItemIds.has(item.id);
                const picked = pickedItemId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    draggable={!submitted && !used}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)}
                    onClick={() => {
                      if (submitted || used) return;
                      labSound.playClick();
                      setPickedItemId(picked ? null : item.id);
                    }}
                    disabled={submitted || used}
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all ${
                      used
                        ? 'border-slate-800 bg-slate-900/40 text-slate-600 line-through'
                        : picked
                        ? 'border-cyan-300 bg-cyan-500/20 text-white scale-[1.02]'
                        : 'border-violet-400/50 bg-violet-500/10 text-violet-100 hover:border-cyan-300 cursor-grab'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {q.targets.map((target) => {
                const placedId = mapping[target.id];
                const placedItem = q.items.find((i) => i.id === placedId);
                const rightMatch = submitted && placedId === q.correctMapping[target.id];
                const wrongMatch = submitted && placedId !== q.correctMapping[target.id];
                return (
                  <div
                    key={target.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const itemId = e.dataTransfer.getData('text/plain');
                      if (itemId) assignItemToTarget(target.id, itemId);
                    }}
                    className={`rounded-xl border border-dashed p-3.5 transition-colors ${
                      rightMatch
                        ? 'border-emerald-400 bg-emerald-500/10'
                        : wrongMatch
                        ? 'border-rose-400 bg-rose-500/10'
                        : pickedItemId
                        ? 'border-cyan-400 bg-cyan-500/10'
                        : 'border-slate-600 bg-slate-900/60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-300 mb-2">{target.label}</div>
                    {placedItem ? (
                      <button
                        type="button"
                        disabled={submitted}
                        onClick={() => clearTarget(target.id)}
                        className="w-full rounded-lg bg-slate-800 px-3 py-2 text-left text-xs font-medium text-white hover:bg-slate-700"
                      >
                        {placedItem.label}
                        {!submitted && <span className="ml-2 text-slate-400">×</span>}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitted || !pickedItemId}
                        onClick={() => pickedItemId && assignItemToTarget(target.id, pickedItemId)}
                        className="w-full rounded-lg border border-slate-700/60 py-2.5 text-center text-xs text-slate-400 hover:border-cyan-400 hover:text-cyan-200 disabled:hover:border-slate-700/60"
                      >
                        {pickedItemId ? 'Klikni ovdje za postavljanje' : 'Ispusti karticu ovdje'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {q.type === 'experiment' && currentExperiment && (
          <div className="rounded-xl border border-cyan-500/30 bg-slate-900/80 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2 text-cyan-200 font-medium">
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                {q.inputLabel}: <strong className="font-mono">{q.inputValue.toFixed(1)}</strong>
                <span className="text-slate-400">·</span>
                bias: <strong className="font-mono">{q.bias.toFixed(1)}</strong>
              </span>
              <span className="text-xs text-slate-300">{q.targetHint}</span>
            </div>

            <div>
              <label
                htmlFor="quiz-exp-weight"
                className="flex items-center justify-between text-sm font-medium text-slate-200 mb-2"
              >
                <span>Težina veze (w)</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {effectiveExpWeight >= 0 ? `+${effectiveExpWeight.toFixed(2)}` : effectiveExpWeight.toFixed(2)}
                </span>
              </label>
              <input
                id="quiz-exp-weight"
                type="range"
                min={q.minWeight}
                max={q.maxWeight}
                step={0.1}
                disabled={submitted}
                value={effectiveExpWeight}
                onChange={(e) => setExpWeight(parseFloat(e.target.value))}
                className="lab-slider w-full"
              />
              <div className="mt-1 flex justify-between text-[11px] font-mono text-slate-500">
                <span>{q.minWeight.toFixed(1)}</span>
                <span>0.0</span>
                <span>+{q.maxWeight.toFixed(1)}</span>
              </div>
            </div>

            {/* Live activation meter with target zone */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="text-slate-300">Trenutna aktivacija neurona</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    currentExperiment.activation >= q.targetMin &&
                    currentExperiment.activation <= q.targetMax
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {currentExperiment.activation.toFixed(2)} ({(currentExperiment.activation * 100).toFixed(0)}%)
                </span>
              </div>
              <div className="relative h-5 w-full overflow-hidden rounded-full bg-slate-800">
                {/* Target zone band */}
                <div
                  className="absolute inset-y-0 bg-emerald-500/30 border-x-2 border-emerald-400"
                  style={{
                    left: `${q.targetMin * 100}%`,
                    width: `${(q.targetMax - q.targetMin) * 100}%`,
                  }}
                />
                {/* Current marker */}
                <div
                  className="absolute inset-y-0 w-2 rounded bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.9)] transition-all duration-150"
                  style={{ left: `calc(${currentExperiment.activation * 100}% - 4px)` }}
                />
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Zelena zona = ciljni raspon ({q.targetMin.toFixed(2)} – {q.targetMax.toFixed(2)})
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Feedback block */}
      {submitted && (
        <div
          className={`mt-5 rounded-xl border p-4 animate-pop-in ${
            isCorrect
              ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-100'
              : 'border-rose-400/60 bg-rose-500/10 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-3">
            {isCorrect ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
            ) : (
              <XCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold text-sm">
                {isCorrect ? 'Bravo! Točan odgovor (+30 bodova)' : 'Skoro! Pogledaj objašnjenje:'}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{q.explanation}</p>
            </div>
          </div>
        </div>
      )}

      {/* Action footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {q.type === 'drag-drop' && !submitted ? (
          <button
            type="button"
            onClick={() => setMapping({})}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Očisti
          </button>
        ) : (
          <div />
        )}

        {!submitted ? (
          <button
            type="button"
            disabled={!canCheck}
            onClick={handleCheck}
            className="rounded-xl bg-cyan-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-45 transition-colors"
          >
            Provjeri odgovor
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <span>{index + 1 < questions.length ? 'Sljedeće pitanje' : 'Završi provjeru'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
