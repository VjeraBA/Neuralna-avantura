export type BadgeId =
  | 'neuronski-pocetnik'
  | 'ai-istrazivac'
  | 'majstor-neuronskih-mreza'
  | 'brzi-ucenik'
  | 'eksperimentator'
  | 'ai-strucnjak';

export interface BadgeDef {
  id: BadgeId;
  title: string;
  description: string;
  color: string;
  icon: 'network' | 'sliders' | 'cpu' | 'zap' | 'flask' | 'award';
}

export const BADGES: BadgeDef[] = [
  {
    id: 'neuronski-pocetnik',
    title: 'Neuronski početnik',
    description: 'Završi Razinu 1: upoznaj slojeve i spoji svoju prvu neuronsku mrežu.',
    color: '#22d3ee',
    icon: 'network',
  },
  {
    id: 'ai-istrazivac',
    title: 'AI istraživač',
    description: 'Završi Razinu 2: savladaj težine, predviđanja i učenje iz pogrešaka.',
    color: '#8b5cf6',
    icon: 'sliders',
  },
  {
    id: 'majstor-neuronskih-mreza',
    title: 'Majstor neuronskih mreža',
    description: 'Završi Razinu 3: istreniraj pravu neuronsku mrežu i analiziraj točnost.',
    color: '#38bdf8',
    icon: 'cpu',
  },
  {
    id: 'brzi-ucenik',
    title: 'Oštro oko za znanje',
    description: 'Ostvari najmanje 4/5 točnih odgovora u bilo kojoj provjeri znanja.',
    color: '#10b981',
    icon: 'zap',
  },
  {
    id: 'eksperimentator',
    title: 'Hrabar eksperimentator',
    description: 'Osvoji barem 150 bonus bodova kroz interaktivne eksperimente.',
    color: '#f59e0b',
    icon: 'flask',
  },
  {
    id: 'ai-strucnjak',
    title: 'Certificirani AI stručnjak',
    description: 'Uspješno dovrši završnu misiju "Misija: Postani AI stručnjak!".',
    color: '#f43f5e',
    icon: 'award',
  },
];

export interface LevelProgress {
  completed: boolean;
  activityScore: number;
  bonusScore: number;
  quizScore: number;
  quizCorrect: number;
  quizTotal: number;
  bestTotal: number;
}

export interface GameProgress {
  nickname: string;
  onboardingDone: boolean;
  levels: {
    1: LevelProgress;
    2: LevelProgress;
    3: LevelProgress;
  };
  finalMissionCompleted: boolean;
  finalMissionScore: number;
  earnedBadges: BadgeId[];
  soundEnabled: boolean;
  reducedMotion: boolean;
}

export const STORAGE_KEY = 'neuralna_avantura_progress_v1';

export function createInitialLevelProgress(): LevelProgress {
  return {
    completed: false,
    activityScore: 0,
    bonusScore: 0,
    quizScore: 0,
    quizCorrect: 0,
    quizTotal: 5,
    bestTotal: 0,
  };
}

export function createInitialProgress(): GameProgress {
  return {
    nickname: '',
    onboardingDone: false,
    levels: {
      1: createInitialLevelProgress(),
      2: createInitialLevelProgress(),
      3: createInitialLevelProgress(),
    },
    finalMissionCompleted: false,
    finalMissionScore: 0,
    earnedBadges: [],
    soundEnabled: true,
    reducedMotion: false,
  };
}

export function calculateTotalScore(progress: GameProgress): number {
  const l1 = progress.levels[1].bestTotal;
  const l2 = progress.levels[2].bestTotal;
  const l3 = progress.levels[3].bestTotal;
  return l1 + l2 + l3 + progress.finalMissionScore;
}

export function calculateTotalBonus(progress: GameProgress): number {
  return (
    progress.levels[1].bonusScore +
    progress.levels[2].bonusScore +
    progress.levels[3].bonusScore
  );
}

export function evaluateUnlockedBadges(progress: GameProgress): BadgeId[] {
  const earned = new Set<BadgeId>(progress.earnedBadges);
  if (progress.levels[1].completed) earned.add('neuronski-pocetnik');
  if (progress.levels[2].completed) earned.add('ai-istrazivac');
  if (progress.levels[3].completed) earned.add('majstor-neuronskih-mreza');

  const hasStrongQuiz =
    progress.levels[1].quizCorrect >= 4 ||
    progress.levels[2].quizCorrect >= 4 ||
    progress.levels[3].quizCorrect >= 4;
  if (hasStrongQuiz) earned.add('brzi-ucenik');

  if (calculateTotalBonus(progress) >= 150) earned.add('eksperimentator');
  if (progress.finalMissionCompleted) earned.add('ai-strucnjak');

  return Array.from(earned);
}

export function recordLevelCompletion(
  progress: GameProgress,
  levelId: 1 | 2 | 3,
  update: {
    activityScore: number;
    bonusScore: number;
    quizScore: number;
    quizCorrect: number;
    quizTotal?: number;
  }
): { next: GameProgress; newlyEarnedBadges: BadgeId[] } {
  const prev = progress.levels[levelId];
  const candidateTotal = update.activityScore + update.bonusScore + update.quizScore;
  const nextLevel: LevelProgress = {
    completed: true,
    activityScore: Math.max(prev.activityScore, update.activityScore),
    bonusScore: Math.max(prev.bonusScore, update.bonusScore),
    quizScore: Math.max(prev.quizScore, update.quizScore),
    quizCorrect: Math.max(prev.quizCorrect, update.quizCorrect),
    quizTotal: update.quizTotal ?? 5,
    bestTotal: Math.max(prev.bestTotal, candidateTotal),
  };

  const draft: GameProgress = {
    ...progress,
    levels: {
      ...progress.levels,
      [levelId]: nextLevel,
    },
  };

  const nextBadges = evaluateUnlockedBadges(draft);
  const newlyEarnedBadges = nextBadges.filter((b) => !progress.earnedBadges.includes(b));

  return {
    next: { ...draft, earnedBadges: nextBadges },
    newlyEarnedBadges,
  };
}

export function recordFinalMission(
  progress: GameProgress,
  score: number
): { next: GameProgress; newlyEarnedBadges: BadgeId[] } {
  const draft: GameProgress = {
    ...progress,
    finalMissionCompleted: true,
    finalMissionScore: Math.max(progress.finalMissionScore, score),
  };
  const nextBadges = evaluateUnlockedBadges(draft);
  const newlyEarnedBadges = nextBadges.filter((b) => !progress.earnedBadges.includes(b));
  return {
    next: { ...draft, earnedBadges: nextBadges },
    newlyEarnedBadges,
  };
}

export function isLevelUnlocked(progress: GameProgress, levelId: 1 | 2 | 3 | 'final'): boolean {
  if (levelId === 1) return true;
  if (levelId === 2) return progress.levels[1].completed;
  if (levelId === 3) return progress.levels[2].completed;
  return progress.levels[1].completed && progress.levels[2].completed && progress.levels[3].completed;
}

export function loadProgress(): GameProgress {
  if (typeof window === 'undefined') return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<GameProgress>;
    const base = createInitialProgress();
    return {
      ...base,
      ...parsed,
      levels: {
        1: { ...base.levels[1], ...(parsed.levels?.[1] ?? {}) },
        2: { ...base.levels[2], ...(parsed.levels?.[2] ?? {}) },
        3: { ...base.levels[3], ...(parsed.levels?.[3] ?? {}) },
      },
      earnedBadges: Array.isArray(parsed.earnedBadges) ? parsed.earnedBadges : [],
    };
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress: GameProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private mode failures
  }
}
