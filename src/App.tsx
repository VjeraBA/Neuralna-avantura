import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Bot,
  Box,
  CheckCircle2,
  Cpu,
  Lock,
  Network,
  Play,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { AiMentorDrawer } from './components/AiMentorDrawer';
import { BadgeIcon } from './components/BadgeIcon';
import { CertificateView } from './components/CertificateView';
import { ConceptGlossaryModal } from './components/ConceptGlossaryModal';
import { FinalMissionView } from './components/FinalMissionView';
import { Lab3DDock } from './components/Lab3DDock';
import { Level1View } from './components/Level1View';
import { Level2View } from './components/Level2View';
import { Level3View } from './components/Level3View';
import { NeuralLabCanvas } from './components/NeuralLabCanvas';
import { OnboardingModal } from './components/OnboardingModal';
import {
  BADGES,
  calculateTotalScore,
  isLevelUnlocked,
  loadProgress,
  recordFinalMission,
  recordLevelCompletion,
  saveProgress,
  type BadgeId,
  type GameProgress,
} from './engine/scoring';
import { labSound } from './engine/sound';
import type {
  Lab3DNetworkSnapshot,
  LabCameraPreset,
  SelectedNeuronInfo,
} from './three/NeuralLabScene';

type ActiveView = 'title' | 'hub' | 'level1' | 'level2' | 'level3' | 'final' | 'certificate';

const INITIAL_3D_NETWORK: Lab3DNetworkSnapshot = {
  inputActivations: [0.72, 0.38],
  hiddenActivations: [0.85, 0.42, 0.68, 0.29],
  outputActivations: [0.79],
  weightsIH: [
    [2.1, -0.8],
    [-1.4, 1.8],
    [1.6, 1.3],
    [-0.9, -1.5],
  ],
  weightsHO: [[2.2, -1.1, 1.5, -0.9]],
};

export default function App() {
  const [progress, setProgress] = useState<GameProgress>(() => {
    const loaded = loadProgress();
    labSound.enabled = loaded.soundEnabled;
    return loaded;
  });

  const [view, setView] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'hub';
    }
    return 'title';
  });

  const [is3DFocus, setIs3DFocus] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<LabCameraPreset>(() =>
    view === 'title' ? 'title' : 'overview'
  );
  const [labPaused, setLabPaused] = useState(false);
  const [selected3DNeuron, setSelected3DNeuron] = useState<SelectedNeuronInfo | null>(null);
  const [liveNetwork, setLiveNetwork] = useState<Lab3DNetworkSnapshot>(INITIAL_3D_NETWORK);
  const [aiContext, setAiContext] = useState('Glavni izbornik laboratorija neuronskih mreža.');

  const [mentorOpen, setMentorOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [celebration, setCelebration] = useState<{
    title: string;
    subtitle: string;
    badges: BadgeId[];
  } | null>(null);

  // Persist progress and reduced motion body class
  useEffect(() => {
    saveProgress(progress);
    labSound.enabled = progress.soundEnabled;
    document.body.classList.toggle('reduced-motion', progress.reducedMotion);
  }, [progress]);

  // Mirror state machine to document.body.dataset.state for accessibility & testing
  useEffect(() => {
    document.body.dataset.state = view === 'title' ? 'title' : 'playing';
  }, [view]);

  const startGame = useCallback(() => {
    labSound.playSignalPulse();
    (document.activeElement as HTMLElement | null)?.blur();
    setView('hub');
    setCameraPreset('overview');
    if (!progress.onboardingDone) {
      setOnboardingOpen(true);
    }
  }, [progress.onboardingDone]);

  // Keyboard Enter/Space start handshake on title screen
  useEffect(() => {
    if (view !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, startGame]);

  const handleNetworkSync = useCallback((snap: Lab3DNetworkSnapshot) => {
    setLiveNetwork(snap);
  }, []);

  const handleUpdateContext = useCallback((ctx: string) => {
    setAiContext(ctx);
  }, []);

  const handleLevelComplete = (
    levelId: 1 | 2 | 3,
    res: { activityScore: number; bonusScore: number; quizScore: number; quizCorrect: number }
  ) => {
    const { next, newlyEarnedBadges } = recordLevelCompletion(progress, levelId, res);
    setProgress(next);
    labSound.playBadgeFanfare();
    const total = res.activityScore + res.bonusScore + res.quizScore;
    setCelebration({
      title: `Razina ${levelId} uspješno završena!`,
      subtitle: `Osvojeno ${total} bodova (${res.quizCorrect}/5 točnih odgovora u kvizu).`,
      badges: newlyEarnedBadges,
    });
    setView('hub');
    setCameraPreset('overview');
  };

  const handleFinalMissionComplete = (score: number) => {
    const { next, newlyEarnedBadges } = recordFinalMission(progress, score);
    setProgress(next);
    setCelebration({
      title: 'Čestitamo! Postao/la si AI stručnjak!',
      subtitle: `Završna misija donesla ti je ${score} bodova. Tvoj certifikat je spreman!`,
      badges: newlyEarnedBadges,
    });
    setView('certificate');
  };

  const totalScore = calculateTotalScore(progress);
  const completedLevelsCount =
    (progress.levels[1].completed ? 1 : 0) +
    (progress.levels[2].completed ? 1 : 0) +
    (progress.levels[3].completed ? 1 : 0);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden text-slate-100">
      {/* Persistent full-bleed 3D Neural Network Laboratory */}
      <NeuralLabCanvas
        network={liveNetwork}
        cameraPreset={is3DFocus ? cameraPreset : view === 'title' ? 'title' : 'overview'}
        reducedMotion={progress.reducedMotion}
        paused={labPaused}
        onSelectNeuron={(info) => {
          setSelected3DNeuron(info);
          if (info) labSound.playClick();
        }}
      />

      {/* TITLE SCREEN — Unobstructed 3D centerpiece with calm left-third lockup */}
      {view === 'title' && (
        <div className="relative z-10 flex min-h-screen flex-col justify-between px-6 py-10 sm:px-12 lg:px-16">
          <div />

          <div className="max-w-lg space-y-6">
            {/* Custom inline SVG brand emblem */}
            <div className="inline-flex items-center gap-3">
              <svg
                width="52"
                height="52"
                viewBox="0 0 56 56"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="2" y="2" width="52" height="52" rx="14" fill="#0b1633" stroke="#22d3ee" strokeWidth="2" />
                <path d="M16 18 L28 28 L40 20 M16 38 L28 28 L40 36" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="16" cy="18" r="4.5" fill="#22d3ee" />
                <circle cx="16" cy="38" r="4.5" fill="#22d3ee" />
                <circle cx="28" cy="28" r="6" fill="#8b5cf6" stroke="#c4b5fd" strokeWidth="1.5" />
                <circle cx="40" cy="20" r="4.5" fill="#10b981" />
                <circle cx="40" cy="36" r="4.5" fill="#10b981" />
              </svg>
              <span className="text-xs font-semibold tracking-wider text-cyan-300">
                Futuristički AI laboratorij
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.06] tracking-tight text-white [text-wrap:balance]">
                Neuralna avantura: Otkrij kako AI uči!
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-slate-300 max-w-md">
                Gradi neuronske mreže, podešavaj težine i istreniraj pravi AI model kroz interaktivne eksperimente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={startGame}
                className="flex items-center gap-2.5 rounded-xl bg-cyan-400 px-7 py-3.5 text-base font-bold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.35)] hover:bg-cyan-300 transition-all whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                <span>{totalScore > 0 ? 'Nastavi avanturu' : 'Započni avanturu'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('hub');
                  setCameraPreset('overview');
                  setOnboardingOpen(true);
                }}
                className="rounded-xl border border-slate-600/80 bg-[#0b1328]/90 px-5 py-3.5 text-sm font-semibold text-slate-200 hover:border-cyan-400 hover:text-white transition-colors whitespace-nowrap"
              >
                Uvodni vodič
              </button>
            </div>
          </div>

          <p className="inline-block w-fit rounded-lg bg-[#050a18]/85 px-3 py-1.5 text-xs text-slate-300">
            Za 7. i 8. razred · 100% na hrvatskom · Bez prijave · Spremanje napretka u pregledniku · Enter za početak
          </p>
        </div>
      )}

      {/* MAIN GAME SHELL */}
      {view !== 'title' && (
        <>
          {/* Compact Top Game HUD (single row, <= 60px tall, solid rgba — no backdrop-filter over WebGL) */}
          <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#060c1f] no-print">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
              <button
                type="button"
                onClick={() => {
                  setIs3DFocus(false);
                  setView('hub');
                  setCameraPreset('overview');
                }}
                className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-white hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Network className="h-5 w-5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[155px] sm:max-w-none">Neuralna avantura</span>
              </button>

              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300 mr-1">
                  <span className="font-mono tabular-nums">
                    Bodovi: <strong className="text-cyan-300">{totalScore}</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono tabular-nums">
                    Značke: <strong className="text-violet-300">{progress.earnedBadges.length}/{BADGES.length}</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    labSound.playClick();
                    setIs3DFocus((f) => {
                      const next = !f;
                      setCameraPreset(next ? 'overview' : 'overview');
                      return next;
                    });
                  }}
                  title="Pregledaj interaktivni 3D model"
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    is3DFocus
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  <Box className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline">3D Lab</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    labSound.playClick();
                    setGlossaryOpen(true);
                  }}
                  aria-label="Pojmovnik"
                  title="Pojmovnik"
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden lg:inline">Pojmovnik</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    labSound.playClick();
                    setMentorOpen(true);
                  }}
                  aria-label="AI savjetnik"
                  title="AI savjetnik"
                  className="flex items-center gap-1.5 rounded-lg border border-violet-500/50 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/25"
                >
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">AI savjetnik</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setProgress((p) => ({ ...p, reducedMotion: !p.reducedMotion }))
                  }
                  aria-label={progress.reducedMotion ? 'Uključi animacije' : 'Smanji animacije'}
                  title={progress.reducedMotion ? 'Uključi animacije' : 'Smanji animacije'}
                  className={`rounded-lg border p-1.5 transition-colors ${
                    progress.reducedMotion
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400'
                  }`}
                >
                  <Wind className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setProgress((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
                  }
                  aria-label={progress.soundEnabled ? 'Isključi zvuk' : 'Uključi zvuk'}
                  title={progress.soundEnabled ? 'Isključi zvuk' : 'Uključi zvuk'}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-400"
                >
                  {progress.soundEnabled ? (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Unobstructed 3D Lab Focus Mode */}
          {is3DFocus ? (
            <Lab3DDock
              cameraPreset={cameraPreset}
              onChangePreset={setCameraPreset}
              paused={labPaused}
              onTogglePause={() => setLabPaused((p) => !p)}
              selectedNeuron={selected3DNeuron}
              onExit3DMode={() => setIs3DFocus(false)}
            />
          ) : (
            <main className="relative z-10 px-4 py-6 sm:px-6 sm:py-8">
              {/* Mobile score strip */}
              <div className="mx-auto mb-4 flex max-w-6xl items-center justify-between text-xs text-slate-300 sm:hidden rounded-xl border border-slate-800 bg-[#0b1328]/90 px-4 py-2 no-print">
                <span className="font-mono tabular-nums">
                  Bodovi: <strong className="text-cyan-300">{totalScore}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  Razine: <strong className="text-emerald-300">{completedLevelsCount}/3</strong>
                </span>
                <span className="font-mono tabular-nums">
                  Značke: <strong className="text-violet-300">{progress.earnedBadges.length}/{BADGES.length}</strong>
                </span>
              </div>

              {/* LAB HUB */}
              {view === 'hub' && (
                <div className="mx-auto max-w-6xl space-y-6 animate-pop-in">
                  {/* Welcome banner */}
                  <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-700/70 bg-[#091124] p-6">
                    <div className="space-y-1.5 max-w-2xl">
                      <p className="text-xs font-medium text-cyan-300">
                        Laboratorij neuronskih mreža · Napredak: {completedLevelsCount}/3 razine
                      </p>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                        Odaberi svoju istraživačku misiju
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        Svaka razina spaja interaktivni eksperiment i kratku provjeru znanja od 5 pitanja. Možeš ih ponavljati koliko god želiš kako bi poboljšao/la rezultat!
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnboardingOpen(true)}
                        className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400"
                      >
                        Uvodni vodič
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('certificate')}
                        className="flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Award className="h-4 w-4" aria-hidden="true" />
                        Certifikat
                      </button>
                    </div>
                  </div>

                  {/* 3 Progressive Levels */}
                  <div className="grid gap-4 md:grid-cols-3">
                    {[
                      {
                        id: 1 as const,
                        label: 'Razina 1 · Početnik',
                        title: 'Upoznaj neurone',
                        desc: 'Razvrstaj neurone u slojeve, poveži mrežu, pokreni animirane signale i istraži kako putuje informacija.',
                        color: 'border-cyan-500/40',
                        accent: 'text-cyan-300',
                        btn: 'bg-cyan-500 text-slate-950 hover:bg-cyan-400',
                        icon: Network,
                        target: 'level1' as ActiveView,
                      },
                      {
                        id: 2 as const,
                        label: 'Razina 2 · Istraživač',
                        title: 'Kako mreža uči?',
                        desc: 'Podešavaj težine veza klizačima, usporedi predviđanja prije i poslije te otkrij kako pogreške vode učenju.',
                        color: 'border-violet-500/40',
                        accent: 'text-violet-300',
                        btn: 'bg-violet-500 text-white hover:bg-violet-400',
                        icon: SlidersHorizontal,
                        target: 'level2' as ActiveView,
                      },
                      {
                        id: 3 as const,
                        label: 'Razina 3 · AI majstor',
                        title: 'Treniraj svoju AI',
                        desc: 'Pokreni pravu neuronsku mrežu u pregledniku, prati graf točnosti i pogreške te otkrij ograničenja AI modela.',
                        color: 'border-sky-500/40',
                        accent: 'text-sky-300',
                        btn: 'bg-sky-500 text-slate-950 hover:bg-sky-400',
                        icon: Cpu,
                        target: 'level3' as ActiveView,
                      },
                    ].map((lvl) => {
                      const unlocked = isLevelUnlocked(progress, lvl.id);
                      const data = progress.levels[lvl.id];
                      const Icon = lvl.icon;
                      return (
                        <div
                          key={lvl.id}
                          className={`flex flex-col rounded-2xl border bg-[#091124] p-5 transition-colors ${
                            unlocked ? lvl.color : 'border-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 border border-slate-700/80">
                              <Icon className={`h-5 w-5 ${unlocked ? lvl.accent : 'text-slate-500'}`} aria-hidden="true" />
                            </div>
                            {data.completed ? (
                              <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                Završeno
                              </span>
                            ) : !unlocked ? (
                              <span className="flex items-center gap-1 text-xs text-slate-500">
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                Zaključano
                              </span>
                            ) : null}
                          </div>

                          <p className={`mt-4 text-xs font-medium ${unlocked ? lvl.accent : 'text-slate-500'}`}>
                            {lvl.label}
                          </p>
                          <h3 className="mt-1 font-display text-xl font-bold text-white">{lvl.title}</h3>
                          <p className="mt-2 text-sm text-slate-300 leading-relaxed flex-1">{lvl.desc}</p>

                          <div className="mt-4 border-t border-slate-800 pt-3 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                            <span>Najbolji rezultat: <strong className="text-white">{data.bestTotal}</strong></span>
                            <span>Kviz: <strong className="text-white">{data.quizCorrect}/5</strong></span>
                          </div>

                          <button
                            type="button"
                            disabled={!unlocked}
                            onClick={() => {
                              labSound.playClick();
                              setView(lvl.target);
                            }}
                            className={`mt-4 w-full rounded-xl py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 ${
                              unlocked ? lvl.btn : ''
                            }`}
                          >
                            {data.completed ? 'Igraj ponovno' : unlocked ? 'Pokreni razinu' : `Završi Razinu ${lvl.id - 1}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Final Mission Card */}
                  {(() => {
                    const finalUnlocked = isLevelUnlocked(progress, 'final');
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-500/40 bg-[#0d1024] p-6">
                        <div className="space-y-1 max-w-2xl">
                          <p className="text-xs font-medium text-rose-300">
                            Završni izazov · {progress.finalMissionCompleted ? 'Uspješno završeno!' : finalUnlocked ? 'Otključano' : 'Otključava se nakon sve 3 razine'}
                          </p>
                          <h3 className="font-display text-2xl font-bold text-white">
                            Misija: Postani AI stručnjak!
                          </h3>
                          <p className="text-sm text-slate-300">
                            Otkrij pogrešno označeni podatak o koraljnom grebenu, istreniraj vlastiti AI model i osvoji završni certifikat.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!finalUnlocked}
                          onClick={() => {
                            labSound.playSignalPulse();
                            setView('final');
                          }}
                          className="rounded-xl bg-rose-500 px-6 py-3 text-sm font-bold text-white hover:bg-rose-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap"
                        >
                          {progress.finalMissionCompleted ? 'Ponovi misiju' : finalUnlocked ? 'Započni misiju' : 'Zaključano'}
                        </button>
                      </div>
                    );
                  })()}

                  {/* Badges Showcase */}
                  <div className="rounded-2xl border border-slate-700/70 bg-[#091124] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-lg font-bold text-white">Značke postignuća</h3>
                      <span className="font-mono text-xs text-slate-400">
                        {progress.earnedBadges.length} / {BADGES.length} osvojeno
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {BADGES.map((badge) => {
                        const earned = progress.earnedBadges.includes(badge.id);
                        return (
                          <div
                            key={badge.id}
                            className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                              earned
                                ? 'border-slate-600 bg-slate-900/90'
                                : 'border-slate-800 bg-slate-950/50 opacity-60'
                            }`}
                          >
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900"
                              style={{ color: earned ? badge.color : '#64748b' }}
                            >
                              <BadgeIcon icon={badge.icon} className="h-5 w-5" />
                            </div>
                            <div>
                              <h4 className="text-sm font-bold text-white">{badge.title}</h4>
                              <p className="mt-0.5 text-xs text-slate-400 leading-snug">{badge.description}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {view === 'level1' && (
                <Level1View
                  reducedMotion={progress.reducedMotion}
                  onNetworkSync={handleNetworkSync}
                  onUpdateContext={handleUpdateContext}
                  onComplete={(res) => handleLevelComplete(1, res)}
                  onBackToHub={() => setView('hub')}
                />
              )}

              {view === 'level2' && (
                <Level2View
                  reducedMotion={progress.reducedMotion}
                  onNetworkSync={handleNetworkSync}
                  onUpdateContext={handleUpdateContext}
                  onComplete={(res) => handleLevelComplete(2, res)}
                  onBackToHub={() => setView('hub')}
                />
              )}

              {view === 'level3' && (
                <Level3View
                  reducedMotion={progress.reducedMotion}
                  onNetworkSync={handleNetworkSync}
                  onUpdateContext={handleUpdateContext}
                  onComplete={(res) => handleLevelComplete(3, res)}
                  onBackToHub={() => setView('hub')}
                />
              )}

              {view === 'final' && (
                <FinalMissionView
                  onNetworkSync={handleNetworkSync}
                  onUpdateContext={handleUpdateContext}
                  onComplete={handleFinalMissionComplete}
                  onBackToHub={() => setView('hub')}
                />
              )}

              {view === 'certificate' && (
                <CertificateView
                  progress={progress}
                  onSaveNickname={(nick) => setProgress((p) => ({ ...p, nickname: nick }))}
                  onBackToHub={() => setView('hub')}
                />
              )}
            </main>
          )}
        </>
      )}

      {/* Achievement Celebration Modal */}
      {celebration && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 no-print"
          role="dialog"
          aria-label="Čestitamo na postignuću"
        >
          <div className="w-full max-w-md rounded-2xl border border-emerald-400/60 bg-[#0b1328] p-7 text-center shadow-2xl animate-pop-in space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">{celebration.title}</h2>
            <p className="text-sm text-slate-300">{celebration.subtitle}</p>
            {celebration.badges.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-cyan-300">Nove osvojene značke:</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {celebration.badges.map((bid) => {
                    const def = BADGES.find((b) => b.id === bid);
                    if (!def) return null;
                    return (
                      <div
                        key={bid}
                        className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <BadgeIcon icon={def.icon} className="h-4 w-4" style={{ color: def.color }} />
                        <span>{def.title}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setCelebration(null)}
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Nastavi istraživanje
            </button>
          </div>
        </div>
      )}

      {/* Drawers & Modals */}
      <AiMentorDrawer
        open={mentorOpen}
        onClose={() => setMentorOpen(false)}
        contextSummary={aiContext}
      />
      <ConceptGlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
      <OnboardingModal
        open={onboardingOpen}
        onFinish={() => {
          setOnboardingOpen(false);
          setProgress((p) => ({ ...p, onboardingDone: true }));
        }}
      />
    </div>
  );
}
