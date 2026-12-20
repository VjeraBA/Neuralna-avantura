import { useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, X } from 'lucide-react';
import type { LabCameraPreset, SelectedNeuronInfo } from '../three/NeuralLabScene';

interface Lab3DDockProps {
  cameraPreset: LabCameraPreset;
  onChangePreset: (preset: LabCameraPreset) => void;
  paused: boolean;
  onTogglePause: () => void;
  selectedNeuron: SelectedNeuronInfo | null;
  onExit3DMode: () => void;
}

const PRESETS: { id: LabCameraPreset; label: string }[] = [
  { id: 'overview', label: 'Pregled' },
  { id: 'side', label: 'Bočni pogled' },
  { id: 'top', label: 'Odozgo' },
  { id: 'core', label: 'Jezgra' },
];

/**
 * Collapsible sleek bottom dock for unobstructed 3D Neural Network Laboratory inspection.
 * Uses solid rgba fills (no backdrop-filter over WebGL).
 */
export function Lab3DDock({
  cameraPreset,
  onChangePreset,
  paused,
  onTogglePause,
  selectedNeuron,
  onExit3DMode,
}: Lab3DDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center px-3 no-print">
      {/* Subtle selected neuron readout above dock */}
      {selectedNeuron && !collapsed && (
        <div className="pointer-events-auto mb-2 rounded-xl border border-cyan-500/40 bg-[#081024] px-4 py-2 text-xs text-slate-200 shadow-lg">
          <strong className="text-cyan-300">
            {selectedNeuron.layer === 'input'
              ? 'Ulazni'
              : selectedNeuron.layer === 'hidden'
              ? 'Skriveni'
              : 'Izlazni'}{' '}
            neuron {selectedNeuron.index + 1}
          </strong>{' '}
          · Aktivacija: <span className="font-mono">{selectedNeuron.activation.toFixed(2)}</span>
        </div>
      )}

      {/* Collapse / Expand tab */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#081024] px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            Prikaži kontrole
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            Sakrij kontrole
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-700/80 bg-[#081024] px-4 py-2.5 shadow-2xl max-w-[94vw]">
          <div className="flex items-center gap-1 rounded-xl bg-slate-900/90 p-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangePreset(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  cameraPreset === p.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400 whitespace-nowrap"
          >
            {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            {paused ? 'Pokreni' : 'Pauza'}
          </button>

          <button
            type="button"
            onClick={onExit3DMode}
            className="flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Natrag u zadatak
          </button>
        </div>
      )}
    </div>
  );
}
