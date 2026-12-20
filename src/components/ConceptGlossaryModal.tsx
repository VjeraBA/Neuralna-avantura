import { BookOpen, Info, X } from 'lucide-react';
import { CONCEPTS } from '../engine/gameData';

interface ConceptGlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

export function ConceptGlossaryModal({ open, onClose }: ConceptGlossaryModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 no-print"
      role="dialog"
      aria-label="Rječnik pojmova"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-[#0b1328] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">Pojmovnik umjetne inteligencije</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori pojmovnik"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="lab-scroll overflow-y-auto p-6 space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 text-sm text-slate-200">
            <Info className="h-5 w-5 shrink-0 text-violet-300 mt-0.5" aria-hidden="true" />
            <p>
              <strong>Važna znanstvena činjenica:</strong> Umjetne neuronske mreže su matematički modeli inspirirani biološkim neuronima, ali nisu kopija ljudskog mozga. AI ne misli, ne osjeća i ne razumije svijet kao čovjek — on samo računa i prilagođava brojeve.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {CONCEPTS.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-700/70 bg-slate-900/70 p-4 space-y-2"
              >
                <h3 className="font-display text-base font-bold text-cyan-300">{c.term}</h3>
                <p className="text-sm text-slate-200 leading-relaxed">{c.shortDef}</p>
                <p className="text-xs text-slate-300">
                  <strong className="text-slate-100">Primjer:</strong> {c.example}
                </p>
                <p className="text-xs text-violet-200/90 border-t border-slate-800 pt-2">
                  {c.scienceNote}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
