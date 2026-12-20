import { useState } from 'react';
import { ArrowRight, Compass, Cpu, Network, SlidersHorizontal, X } from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
}

const STEPS = [
  {
    title: 'Dobrodošao/la u Neuralni laboratorij!',
    body: 'Postaješ mladi AI istraživač. Kroz tri razine otkrit ćeš kako računala prepoznaju uzorke, zašto griješe i kako iz pogrešaka postupno uče.',
    note: 'Bez registracije i bez prikupljanja osobnih podataka — tvoj napredak sprema se samo u ovom pregledniku.',
    icon: Compass,
  },
  {
    title: 'Eksperimentiraj, povlači i promatraj',
    body: 'Umjesto dosadnog učenja napamet, gradit ćeš mreže, pomicati klizače težina, gledati 3D model uživo i pokretati pravo treniranje u pregledniku.',
    note: 'Pogreške su dio znanosti! Svaki eksperiment daje ti odmah jasno objašnjenje i bonus bodove.',
    icon: SlidersHorizontal,
  },
  {
    title: 'Zapamti: AI je matematika, ne čarolija',
    body: 'Umjetna neuronska mreža inspirirana je mozgom, ali ne razmišlja niti osjeća kao čovjek. Ona uči tako što milijune puta fino podešava brojeve zvane težine.',
    note: 'Spremni? Kreni s Razinom 1 i osvoji svoju prvu značku "Neuronski početnik"!',
    icon: Cpu,
  },
];

export function OnboardingModal({ open, onFinish }: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  if (!open) return null;

  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 no-print"
      role="dialog"
      aria-label="Uvodni vodič"
    >
      <div className="w-full max-w-lg rounded-2xl border border-cyan-500/40 bg-[#0b1328] p-6 sm:p-7 shadow-2xl animate-pop-in">
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label="Preskoči uvodni vodič"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-xs font-medium text-cyan-300">
          Uvodni vodič · Korak {step + 1} od {STEPS.length}
        </p>
        <h2 className="mt-1 font-display text-2xl font-bold text-white">{current.title}</h2>
        <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-200">{current.body}</p>
        <p className="mt-3 rounded-xl border border-slate-700/70 bg-slate-900/70 p-3 text-xs sm:text-sm text-slate-300">
          {current.note}
        </p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-7 bg-cyan-400' : 'w-2 bg-slate-700'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="rounded-xl px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Natrag
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (step + 1 < STEPS.length) setStep(step + 1);
                else onFinish();
              }}
              className="flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              {step + 1 < STEPS.length ? (
                <>
                  <span>Dalje</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  <Network className="h-4 w-4" aria-hidden="true" />
                  <span>Uđi u laboratorij</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
